/** Longitude, latitude and elevation in meters (null when the file does not give one). */
export type Point = [lon: number, lat: number, ele: number | null];
export type Waypoint = {
  lon: number;
  lat: number;
  name: string;
  description: string;
  /** What kind of place it is. Which of the three says so depends on the program the file is for. */
  comment: string;
  symbol: string;
  type: string;
};
export type Gpx = {
  name: string | null;
  /** What the track is for, such as "cycling", as the file says it. */
  activity: string | null;
  /** The pieces of the line. Between two pieces nothing is drawn or measured. */
  segments: Point[][];
  waypoints: Waypoint[];
  /** When a recording began and ended, as the file writes it. Null for a planned route. */
  recorded: { from: string; to: string } | null;
};

export class GpxError extends Error {}

// Read with pattern scans instead of an XML parser: Node has none built in, and only a few
// elements matter. This also accepts slightly broken files, which are common.

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** The text an element holds, with its entities and CDATA sections read. */
export function decodeText(raw: string): string {
  return raw
    .split(/(<!\[CDATA\[[\s\S]*?\]\]>)/)
    .map((part) =>
      part.startsWith('<![CDATA[')
        ? part.slice(9, -3)
        : part.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (whole, hex, decimal, name) => {
            if (name) return ENTITIES[name.toLowerCase()] ?? whole;
            const code = hex ? parseInt(hex, 16) : Number(decimal);
            return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
          }),
    )
    .join('')
    .trim();
}

/** The elements called `tag`, also with a namespace prefix: their attributes and content. */
function* elements(xml: string, tag: string): Generator<{ attributes: string; content: string }> {
  const pattern = new RegExp(
    `<((?:[\\w.-]+:)?${tag})(\\s(?:[^>"']|"[^"]*"|'[^']*')*?)?(?:/>|>([\\s\\S]*?)</\\1\\s*>)`,
    'g',
  );
  for (const match of xml.matchAll(pattern)) {
    yield { attributes: match[2] ?? '', content: match[3] ?? '' };
  }
}

function textOf(xml: string, tag: string): string {
  for (const { content } of elements(xml, tag)) return decodeText(content);
  return '';
}

function positionOf(attributes: string): { lat: number; lon: number } | null {
  const number = (name: string) => {
    const match = new RegExp(`\\s${name}\\s*=\\s*["']\\s*([^"']+?)\\s*["']`).exec(attributes);
    return match ? Number(match[1]) : NaN;
  };
  const lat = number('lat');
  const lon = number('lon');
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

function pointsOf(xml: string, tag: string): Point[] {
  const points: Point[] = [];
  for (const { attributes, content } of elements(xml, tag)) {
    const position = positionOf(attributes);
    if (!position) continue;
    const text = textOf(content, 'ele');
    const ele = text === '' ? NaN : Number(text);
    points.push([position.lon, position.lat, Number.isFinite(ele) ? ele : null]);
  }
  return points;
}

/** The first and last time in the track. Some planned routes have the same time at every point: that is none. */
function recordedIn(xml: string): Gpx['recorded'] {
  const times = [...elements(xml, 'trkseg')]
    .flatMap(({ content }) => [...elements(content, 'time')].map((time) => time.content.trim()))
    .filter((time) => !Number.isNaN(Date.parse(time)));
  const [from, to] = [times[0], times.at(-1)];
  return from && to && Date.parse(to) > Date.parse(from) ? { from, to } : null;
}

/** The text of the first `tag` that the file, its track or its route has, and not one of their points. */
function headOf(xml: string, tag: string, parents: string[]): string | null {
  for (const parent of parents) {
    for (const { content } of elements(xml, parent)) {
      const text = textOf(content.split(/<(?:[\w.-]+:)?(?:trkseg|rtept|author)\b/)[0]!, tag);
      if (text) return text;
    }
  }
  return null;
}

export function parseGpx(text: string): Gpx {
  const xml = text.replace(/<!--[\s\S]*?-->/g, '');
  if (!/<(?:[\w.-]+:)?gpx\b/.test(xml)) throw new GpxError('This is not a GPX file.');

  const isLine = (points: Point[]) => points.length >= 2;
  let segments = [...elements(xml, 'trkseg')]
    .map(({ content }) => pointsOf(content, 'trkpt'))
    .filter(isLine);
  // A file with both has the same way twice: the route is then only the turns of the track.
  if (segments.length === 0) {
    segments = [...elements(xml, 'rte')].map(({ content }) => pointsOf(content, 'rtept')).filter(isLine);
  }

  const waypoints: Waypoint[] = [];
  for (const { attributes, content } of elements(xml, 'wpt')) {
    const position = positionOf(attributes);
    if (position) {
      waypoints.push({
        ...position,
        name: textOf(content, 'name'),
        description: textOf(content, 'desc'),
        comment: textOf(content, 'cmt'),
        symbol: textOf(content, 'sym'),
        type: textOf(content, 'type'),
      });
    }
  }

  if (segments.length === 0 && waypoints.length === 0) {
    throw new GpxError('This GPX file has no track, route or waypoints.');
  }
  return {
    name: headOf(xml, 'name', ['trk', 'rte', 'metadata']),
    activity: headOf(xml, 'type', ['trk', 'rte']),
    segments,
    waypoints,
    recorded: recordedIn(xml),
  };
}
