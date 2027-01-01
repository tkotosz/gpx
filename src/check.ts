import { kilometers, meters } from './format.ts';
import type { Gpx, Point, Waypoint } from './gpx.ts';
import { oneLine } from './details.ts';
import { buildRoute, metersBetween, placesAlong, type Route } from './route.ts';

/** A problem is something a device or service will not show as meant. A note may be just right: only look. */
export type Finding = { level: 'problem' | 'note'; text: string };

/** Garmin Connect reads these from <type>, by the names of its course points (from its FIT SDK). */
const GARMIN_TYPES = new Set(
  (
    'generic summit valley water food danger left right straight first_aid fourth_category third_category ' +
    'second_category first_category hors_category sprint left_fork right_fork middle_fork slight_left sharp_left ' +
    'slight_right sharp_right u_turn segment_start segment_end campsite aid_station rest_area general_distance ' +
    'service energy_gel sports_drink mile_marker checkpoint shelter meeting_spot overlook toilet shower gear ' +
    'sharp_curve steep_incline tunnel bridge obstacle crossing store transition navaid transport alert info'
  ).split(' '),
);

/** Ride with GPS reads these from <cmt> (ridewithgps.com/api/v1/doc/reference/points_of_interest). */
const RIDE_WITH_GPS_TYPES = new Set(
  (
    'camping lodging parking food viewpoint restroom generic aid_station bar bike_shop bike_parking ' +
    'convenience_store first_aid hospital rest_stop trailhead geocache water control winery start stop finish atm ' +
    'caution coffee ferry gas library monument park segment_start segment_end shopping shower summit swimming ' +
    'transit bikeshare'
  ).split(' '),
);

/** Garmin leaves out a waypoint beside the line. This much is only rounding, in meters. */
const ON_THE_LINE = 10;
/** A step this long, and this many times longer than usual in the file, is a straight line worth a look. */
const LONG_STEP = 1000;
const UNUSUAL = 15;
/** Two days this close to each other connect, in meters. */
const CONNECTED = 200;

/** `water (3), tap (1)`, the most frequent first. */
function counted(names: string[]): string {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => `${oneLine(name)} (${count})`)
    .join(', ');
}

function unknownTypes(waypoints: Waypoint[], of: 'type' | 'comment', known: Set<string>, rest: string): Finding[] {
  const missing = waypoints.filter((waypoint) => waypoint[of] === '').length;
  const unknown = waypoints.map((waypoint) => waypoint[of]).filter((name) => name !== '' && !known.has(name));
  const tag = of === 'type' ? '<type>' : '<cmt>';
  const findings: Finding[] = [];
  if (unknown.length > 0) findings.push({ level: 'problem', text: `${tag} ${rest}: ${counted(unknown)}` });
  if (missing > 0) findings.push({ level: 'problem', text: `${tag} is missing on ${missing} of ${waypoints.length} waypoints` });
  return findings;
}

function longSteps(route: Route): Finding[] {
  const steps = [...route.distances].slice(1).map((distance, i) => distance - route.distances[i]!);
  const usual = steps.toSorted((a, b) => a - b)[steps.length >> 1] ?? 0;
  const long = steps.flatMap((step, i) =>
    step >= LONG_STEP && step >= usual * UNUSUAL ? [`${kilometers(step)} at ${kilometers(route.distances[i]!)}`] : [],
  );
  return long.length === 0 ? [] : [{ level: 'note', text: `long straight lines, a ferry or a gap: ${long.join(', ')}` }];
}

export function check(gpx: Gpx): Finding[] {
  const findings: Finding[] = [];
  const { segments, waypoints } = gpx;
  if (segments.length === 0) {
    findings.push({ level: 'problem', text: 'there is no track, only waypoints' });
  } else {
    const route = buildRoute(segments);
    if (!route.elevations) findings.push({ level: 'note', text: 'there is no elevation' });
    for (let i = 1; i < segments.length; i++) {
      const gap = metersBetween(segments[i - 1]!.at(-1)!, segments[i]![0]!);
      findings.push({ level: 'note', text: `the track is interrupted: piece ${i + 1} starts ${meters(gap)} from the end of piece ${i}` });
    }
    findings.push(...longSteps(route));
    placesAlong(route, waypoints).forEach(({ away, distance }, i) => {
      if (away <= ON_THE_LINE) return;
      const name = oneLine(waypoints[i]!.name) || 'a waypoint without a name';
      findings.push({
        level: 'problem',
        text: `${name} is ${meters(away)} beside the track at ${kilometers(distance)}: Garmin leaves it out`,
      });
    });
  }
  findings.push(
    ...unknownTypes(waypoints, 'type', GARMIN_TYPES, 'is not a name Garmin knows, which gives a plain flag'),
    ...unknownTypes(waypoints, 'comment', RIDE_WITH_GPS_TYPES, 'is not a name Ride with GPS knows, which gives a plain icon'),
  );
  return findings;
}

/** For the days of a trip: whether this one starts where the one before ended. */
export function checkConnection(before: { file: string; gpx: Gpx }, gpx: Gpx): Finding[] {
  const end: Point | undefined = before.gpx.segments.at(-1)?.at(-1);
  const start = gpx.segments[0]?.[0];
  if (!end || !start) return [];
  const gap = metersBetween(end, start);
  return gap <= CONNECTED ? [] : [{ level: 'note', text: `it starts ${kilometers(gap)} from the end of ${before.file}` }];
}

export function findingsText(file: string, findings: Finding[]): string {
  const problems = findings.filter(({ level }) => level === 'problem').length;
  const verdict = problems === 0 ? 'no problems' : problems === 1 ? '1 problem' : `${problems} problems`;
  return [`${oneLine(file)}: ${verdict}`, ...findings.map(({ level, text }) => `  ${level.padEnd(7)}  ${text}`)].join('\n');
}
