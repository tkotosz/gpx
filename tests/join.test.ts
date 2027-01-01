import { expect, test } from 'vitest';
import type { Gpx, Point, Waypoint } from '../src/gpx.ts';
import { parseGpx } from '../src/gpx.ts';
import { gpxText, join, thin } from '../src/join.ts';
import { buildRoute, placesAlong, totalsOf } from '../src/route.ts';

const DEGREE = 111195;
const at = (x: number, y = 0, ele: number | null = 0): Point => [x / DEGREE, y / DEGREE, ele];
const waypoint = (x: number, y: number, name: string, comment: string): Waypoint => ({
  lon: x / DEGREE, lat: y / DEGREE, name, description: 'Nice', comment, symbol: '', type: '',
});
const day = (name: string, points: Point[], waypoints: Waypoint[] = []): { file: string; gpx: Gpx } => ({
  file: `${name}.gpx`,
  gpx: { name, activity: 'cycling', segments: [points], waypoints, recorded: null },
});
/** A winding, hilly way with a point every 10 meters. */
const winding = (from: number, to: number) =>
  Array.from({ length: (to - from) / 10 + 1 }, (_, i) => {
    const x = from + i * 10;
    return at(x, Math.sin(x / 300) * 200, 300 + Math.sin(x / 500) * 80);
  });

test('thinning keeps the line, its length and its climbing', () => {
  const points = winding(0, 20_000);
  const fewer = thin(points, new Set());
  expect(fewer.length).toBeLessThan(points.length / 4);
  const line = buildRoute([fewer]);
  const aside = placesAlong(line, points.map(([lon, lat]) => ({ lon, lat }))).map(({ away }) => away);
  expect(Math.max(...aside)).toBeLessThanOrEqual(5.1);
  const [before, after] = [totalsOf(buildRoute([points])), totalsOf(line)];
  expect(after.distance / before.distance).toBeCloseTo(1, 2);
  expect(after.climb!.ascent / before.climb!.ascent).toBeCloseTo(1, 1);
});

test('a straight road over a hill keeps its hill', () => {
  const hill = Array.from({ length: 101 }, (_, i) => at(i * 10, 0, 50 - Math.abs(50 - i)));
  expect(thin(hill, new Set())).toEqual([hill[0], hill[50], hill[100]]);
});

test('joins days into one line, with waypoints that stay exactly on it', () => {
  const [one, two] = [winding(0, 5000), winding(5000, 9000)];
  const place = (point: Point, name: string, kind: string) => waypoint(point[0] * DEGREE, point[1] * DEGREE, name, kind);
  const camp = one.at(-1)!;
  const { gpx, gaps } = join(
    [
      day('Day 1', one, [place(one[123]!, 'Tap', 'water'), place(camp, 'Camp', 'camping')]),
      day('Day 2', two, [place(camp, 'Camp', 'camping'), place(two[77]!, 'Tap', 'water')]),
    ],
    'Trip',
    new Set(),
  );
  expect(gpx.segments).toHaveLength(1);
  // the camp is on both days and kept once; the taps are far apart and are two
  expect(gpx.waypoints.map(({ name, description }) => `${name}: ${description}`)).toEqual([
    'Tap: Day 1. Nice',
    'Camp: Day 1. Nice',
    'Tap: Day 2. Nice',
  ]);
  const line = new Set(gpx.segments[0]!.map(([lon, lat]) => `${lon} ${lat}`));
  for (const { lon, lat } of gpx.waypoints) expect(line).toContain(`${lon} ${lat}`);
  expect(gaps).toEqual([{ before: 'Day 1.gpx', after: 'Day 2.gpx', meters: 0 }]);
});

test('leaves out the kinds that are not wanted', () => {
  const waypoints = [waypoint(0, 0, 'Tap', 'water'), waypoint(100, 0, 'Shop', 'convenience_store'), waypoint(200, 0, 'Odd', '')];
  const { gpx } = join([day('Day 1', [at(0), at(100), at(200)], waypoints)], 'Trip', new Set(['water', 'convenience store'] as const));
  expect(gpx.waypoints.map(({ name }) => name)).toEqual(['Odd']);
});

test('a day without a track is refused, as the overview would miss it', () => {
  expect(() => join([day('Day 1', [at(0), at(9)]), day('Day 2', [])], 'Trip', new Set())).toThrow('Day 2.gpx has no track');
});

test('what is written can be read again, whatever the names hold', () => {
  const gpx: Gpx = {
    name: 'Up & down <fast>',
    activity: 'cycling',
    segments: [[[18.5, 47.25, 120.5], [18.6, 47.3, null]]],
    waypoints: [{ ...waypoint(0, 0, 'A "tap" & more', 'water'), symbol: 'Drinking Water', type: 'water', description: 'x < y' }],
    recorded: null,
  };
  expect(parseGpx(gpxText(gpx))).toEqual(gpx);
  expect(gpxText({ ...gpx, name: 'bell\u0007' })).toContain('<name>bell</name>');
});
