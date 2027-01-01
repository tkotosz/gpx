import type { Gpx, Point, Waypoint } from './gpx.ts';
import { kindOf, type Kind } from './kinds.ts';
import { buildRoute, indexBefore, metersBetween, placesAlong } from './route.ts';

export type Day = { file: string; gpx: Gpx };
export type Joined = { gpx: Gpx; gaps: { before: string; after: string; meters: number }[] };

/** How far the joined line may be from the original, in meters: to the side, and in elevation. */
const ASIDE = 5;
const UP_OR_DOWN = 2;
/** The same name on two days within this many meters is the same place. */
const SAME_PLACE = 200;

/**
 * Leaves out the points a line does not need (Douglas-Peucker). Elevation counts too, or a straight road
 * over a hill would become flat. The points in `kept` always stay.
 */
export function thin(points: Point[], kept: Set<number>): Point[] {
  const distances = buildRoute([points]).distances;
  const stays = points.map((_, i) => i === 0 || i === points.length - 1 || kept.has(i));
  const fixed = [...stays.keys()].filter((i) => stays[i]);
  const open = fixed.slice(1).map((to, i) => [fixed[i]!, to] as const);
  for (let piece = open.pop(); piece; piece = open.pop()) {
    const [from, to] = piece;
    const [a, b] = [points[from]!, points[to]!];
    const y = 111195;
    const x = y * Math.cos((a[1] * Math.PI) / 180);
    const [dx, dy] = [(b[0] - a[0]) * x, (b[1] - a[1]) * y];
    const length = dx * dx + dy * dy;
    let worst = 1;
    let at = -1;
    for (let i = from + 1; i < to; i++) {
      const p = points[i]!;
      const [px, py] = [(p[0] - a[0]) * x, (p[1] - a[1]) * y];
      const part = length > 0 ? Math.min(1, Math.max(0, (px * dx + py * dy) / length)) : 0;
      const way = distances[to]! - distances[from]!;
      const done = way > 0 ? (distances[i]! - distances[from]!) / way : 0;
      const height = p[2] === null || a[2] === null || b[2] === null ? 0 : Math.abs(p[2] - a[2] - (b[2] - a[2]) * done);
      const off = Math.max(Math.hypot(px - part * dx, py - part * dy) / ASIDE, height / UP_OR_DOWN);
      if (off > worst) [worst, at] = [off, i];
    }
    if (at >= 0) {
      stays[at] = true;
      open.push([from, at], [at, to]);
    }
  }
  return points.filter((_, i) => stays[i]);
}

/** Puts the days of a trip into one line, with their waypoints, except those of the kinds in `without`. */
export function join(days: Day[], name: string, without: Set<Kind>): Joined {
  const line: Point[] = [];
  const waypoints: (Waypoint & { day: Day })[] = [];
  const gaps: Joined['gaps'] = [];
  days.forEach((day, number) => {
    const points = day.gpx.segments.flat();
    if (points.length === 0) throw new Error(`${day.file} has no track.`);
    const chosen = day.gpx.waypoints.filter((waypoint) => {
      const kind = kindOf(waypoint);
      return !kind || !without.has(kind);
    });

    // the step a waypoint lies on stays as it is, so the waypoint stays on the line
    const route = buildRoute([points]);
    const kept = new Set<number>();
    for (const { distance } of placesAlong(route, chosen)) {
      const i = indexBefore(route.distances, distance);
      kept.add(i).add(i + 1);
    }
    const last = line.at(-1);
    if (last) gaps.push({ before: days[number - 1]!.file, after: day.file, meters: metersBetween(last, points[0]!) });
    line.push(...thin(points, kept));

    for (const waypoint of chosen) {
      const isKnown = waypoints.some(
        (other) =>
          other.day !== day &&
          other.name === waypoint.name &&
          metersBetween([other.lon, other.lat, null], [waypoint.lon, waypoint.lat, null]) <= SAME_PLACE,
      );
      if (isKnown) continue;
      const from = day.gpx.name ?? day.file;
      waypoints.push({ ...waypoint, day, description: [from, waypoint.description].filter(Boolean).join('. ') });
    }
  });
  return {
    gpx: {
      name,
      activity: days[0]?.gpx.activity ?? null,
      segments: [line],
      waypoints: waypoints.map(({ day: _, ...waypoint }) => waypoint),
      recorded: null,
    },
    gaps,
  };
}

/** Text for XML: characters that it cannot hold at all are left out. */
const escape = (text: string) =>
  text
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/[&<>]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[character]!);

export function gpxText({ name, activity, segments, waypoints }: Gpx): string {
  const element = (tag: string, text: string | null) => (text ? `<${tag}>${escape(text)}</${tag}>` : '');
  const position = (lat: number, lon: number) => `lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="gpx (github.com/tkotosz/gpx)" xmlns="http://www.topografix.com/GPX/1/1">',
    `<metadata>${element('name', name)}</metadata>`,
    // the order of the elements is the one the GPX schema asks for
    ...waypoints.map(
      (w) =>
        `<wpt ${position(w.lat, w.lon)}>${element('name', w.name)}${element('cmt', w.comment)}` +
        `${element('desc', w.description)}${element('sym', w.symbol)}${element('type', w.type)}</wpt>`,
    ),
    `<trk>${element('name', name)}${element('type', activity)}`,
    ...segments.flatMap((segment) => [
      '<trkseg>',
      ...segment.map(
        ([lon, lat, ele]) => `<trkpt ${position(lat, lon)}>${ele === null ? '' : `<ele>${ele.toFixed(1)}</ele>`}</trkpt>`,
      ),
      '</trkseg>',
    ]),
    '</trk>',
    '</gpx>',
    '',
  ].join('\n');
}
