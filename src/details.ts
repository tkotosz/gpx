import { kilometers, meters } from './format.ts';
import type { Gpx } from './gpx.ts';
import { kindOf, type Kind } from './kinds.ts';
import { buildRoute, climbingOf, placesAlong, totalsOf, valueAt } from './route.ts';

/** What `gpx details` tells about a file, and the shape of its --json. Lengths and heights are in meters. */
export type Details = {
  file: string;
  name: string | null;
  distance: number | null;
  ascent: number | null;
  descent: number | null;
  highest: number | null;
  lowest: number | null;
  recorded: { from: string; to: string; seconds: number } | null;
  waypoints: {
    name: string;
    kind: Kind | null;
    description: string;
    lat: number;
    lon: number;
    /** How far along the route its nearest place is, and how far the waypoint is from there. */
    distance: number | null;
    away: number | null;
    /** Climbed from the start to there. */
    ascent: number | null;
    /** What the file itself says about the kind of place. */
    cmt: string;
    sym: string;
    type: string;
  }[];
};

/** From here on a waypoint counts as beside the route, in meters. */
const BESIDE = 50;

export function detailsOf(file: string, gpx: Gpx): Details {
  const route = gpx.segments.length > 0 ? buildRoute(gpx.segments) : null;
  const totals = route && totalsOf(route);
  const climbing = route && climbingOf(route);
  const { ascent = null, descent = null, highest = null, lowest = null } = totals?.climb ?? {};
  const places = route ? placesAlong(route, gpx.waypoints) : [];
  const waypoints = gpx.waypoints.map((waypoint, i) => {
    const { name, description, lat, lon } = waypoint;
    const { distance = null, away = null } = places[i] ?? {};
    const climbed = route && climbing && distance !== null ? valueAt(route.distances, climbing.ascents, distance) : null;
    const { comment: cmt, symbol: sym, type } = waypoint;
    return { name, kind: kindOf(waypoint), description, lat, lon, distance, away, ascent: climbed, cmt, sym, type };
  });
  // without a route all distances are null, and the order of the file stays
  waypoints.sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
  const recorded = gpx.recorded && {
    ...gpx.recorded,
    seconds: (Date.parse(gpx.recorded.to) - Date.parse(gpx.recorded.from)) / 1000,
  };
  return {
    file,
    name: gpx.name,
    distance: totals?.distance ?? null,
    ascent,
    descent,
    highest,
    lowest,
    recorded,
    waypoints,
  };
}

/** Names come from the file: no line breaks, and nothing that a terminal would take as a command. */
export const oneLine = (text: string) => text.replace(/\p{Cc}+/gu, ' ').trim();

function nameOf({ name, away }: Details['waypoints'][number]): string {
  return oneLine(name) + (away !== null && away >= BESIDE ? ` (${meters(away)} from the route)` : '');
}

/** Breaks a text between words into lines of at most `width` characters. A longer word gets its own line. */
function wrap(text: string, width: number): string[] {
  const lines = [''];
  for (const word of text.split(' ')) {
    const line = lines.at(-1)!;
    if (line === '') lines[lines.length - 1] = word;
    else if (line.length + 1 + word.length <= width) lines[lines.length - 1] = `${line} ${word}`;
    else lines.push(word);
  }
  return lines;
}

function duration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}

const localTime = (time: string) => new Date(time).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' });

export function detailsText(details: Details): string {
  const { distance, ascent, descent, highest, lowest, recorded, waypoints } = details;
  const lines = [oneLine(details.name ?? details.file)];
  const pair = (left: [string, number | null], right: [string, number | null]) => {
    if (left[1] === null || right[1] === null) return;
    lines.push(`${left[0].padEnd(10)} ${meters(left[1]).padEnd(10)} ${right[0].padEnd(8)} ${meters(right[1])}`);
  };
  if (distance !== null) lines.push(`${'Distance'.padEnd(10)} ${kilometers(distance)}`);
  pair(['Ascent', ascent], ['Descent', descent]);
  pair(['Highest', highest], ['Lowest', lowest]);
  if (distance !== null && ascent === null) lines.push(`${'Elevation'.padEnd(10)} not in this file`);
  if (recorded) lines.push(`${'Recorded'.padEnd(10)} ${localTime(recorded.from)}, ${duration(recorded.seconds)} in total`);

  if (waypoints.length > 0) {
    const columns = waypoints.map((waypoint) => ({
      at: waypoint.distance === null ? '' : kilometers(waypoint.distance),
      climbed: waypoint.ascent === null ? '' : `+${meters(waypoint.ascent)}`,
      kind: waypoint.kind ?? '-',
      name: nameOf(waypoint),
    }));
    const widthOf = (column: 'at' | 'climbed' | 'kind') => Math.max(...columns.map((row) => row[column].length));
    const [at, climbed, kind] = [widthOf('at'), widthOf('climbed'), widthOf('kind')];
    lines.push('', `Waypoints (${waypoints.length})${climbed > 0 ? ', with the climbing up to each' : ''}`);
    for (const row of columns) {
      // without a route, or without elevation, there is no column for it
      const numbers = [row.at.padStart(at), row.climbed.padStart(climbed)].filter((cell) => cell !== '');
      lines.push(`  ${[...numbers, row.kind.padEnd(kind), row.name].join('  ')}`.trimEnd());
    }
  }
  return lines.join('\n');
}

/** What `gpx pois` prints: every waypoint with its whole description, in lines of at most `width` characters. */
export function poisText({ name, file, waypoints }: Details, width = Infinity): string {
  const title = `${oneLine(name ?? file)}: ${waypoints.length === 0 ? 'no' : waypoints.length} waypoints`;
  const indent = '    ';
  const blocks = waypoints.map((waypoint) => {
    const { distance, kind, description } = waypoint;
    const head = [distance === null ? null : kilometers(distance), kind, nameOf(waypoint)].filter(Boolean).join('  ');
    const lines = description.split(/\r?\n/).map(oneLine).filter(Boolean);
    return [head, ...lines.flatMap((line) => wrap(line, width - indent.length)).map((line) => indent + line)].join('\n');
  });
  return [title, ...blocks].join('\n\n');
}
