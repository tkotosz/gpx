import { expect, test } from 'vitest';
import type { Point } from '../src/gpx.ts';
import { buildRoute, climbingOf, directionAt, elevationAt, gradientAt, nearestTo, placesAlong, positionAt, totalsOf } from '../src/route.ts';

/** One degree on the sphere's equator. */
const DEGREE = 111195;
/** A way along the equator with a point every 100 meters. */
const way = (elevations: (number | null)[], startsAt = 0): Point[] =>
  elevations.map((ele, i) => [startsAt + (i * 100) / DEGREE, 0, ele]);

const climb = Array.from({ length: 11 }, (_, i) => 200 + i * 10);

test('measures distance and climbing', () => {
  const totals = totalsOf(buildRoute([way([...climb, ...climb.toReversed().slice(1)])]));
  expect(totals.distance).toBeCloseTo(2000, 0);
  // smoothing takes a little off the top
  expect(totals.climb!.ascent).toBeGreaterThan(95);
  expect(totals.climb!.ascent).toBeLessThanOrEqual(100);
  expect(totals.climb!.descent).toBeCloseTo(totals.climb!.ascent, 5);
  expect(totals.climb!.lowest).toBe(200);
});

test('does not count noise as climbing', () => {
  const noisy = Array.from({ length: 200 }, (_, i) => 100 + (i % 2) * 0.8);
  expect(totalsOf(buildRoute([way(noisy)])).climb!.ascent).toBe(0);
});

test('does not measure the jump between two pieces', () => {
  const route = buildRoute([way([0, 1, 2]), way([2, 3, 4], 5)]);
  expect(totalsOf(route).distance).toBeCloseTo(400, 0);
  // halfway in the jump: nearest is an end, not the line between
  expect(nearestTo(route, 2.5, 0).away).toBeGreaterThan(200_000);
});

test('fills gaps in the elevation, and knows when there is none', () => {
  const route = buildRoute([way([null, 10, null, 30, null])]);
  expect(elevationAt(route, 200)).toBeCloseTo(20, 1);
  expect(elevationAt(route, 400)).toBeCloseTo(30, 1);
  expect(buildRoute([way([null, null])]).elevations).toBeNull();
  expect(totalsOf(buildRoute([way([0, 0, 0])])).climb).toBeNull();
});

test('finds places along the way', () => {
  const route = buildRoute([way(climb)]);
  expect(gradientAt(route, 500)).toBeCloseTo(10, 1);
  const [lon, lat] = positionAt(route, 250);
  expect([lon * DEGREE, lat]).toEqual([expect.closeTo(250, 0), 0]);
  const near = nearestTo(route, 330 / DEGREE, 20 / DEGREE);
  expect(near.distance).toBeCloseTo(330, 0);
  expect(near.away).toBeCloseTo(20, 0);
});

test('survives points that are all in one place', () => {
  const route = buildRoute([[[1, 1, 5], [1, 1, 6]]]);
  expect(totalsOf(route).distance).toBe(0);
  expect(positionAt(route, 0)).toEqual([1, 1]);
});

test('the direction of travel ignores single steps that point back', () => {
  const jitter = [0, 10, 20, 17, 30, 40].map((meters): Point => [meters / DEGREE, 0, null]);
  const route = buildRoute([jitter]);
  expect(Math.abs(directionAt(route, 21, 1))).toBeCloseTo(180);
  expect(directionAt(route, 21, 15)).toBeCloseTo(0);
  const north = buildRoute([[[0, 0, null], [0, 1, null]]]);
  expect(directionAt(north, 50, 10)).toBeCloseTo(-90);
});

test('on a stretch there and back, the order of the list tells which pass is meant', () => {
  const there = way(Array.from({ length: 21 }, () => 0));
  const route = buildRoute([[...there, ...there.toReversed().slice(1)]]);
  const at = (meters: number) => ({ lon: meters / DEGREE, lat: 0 });
  const along = (...meters: number[]) => placesAlong(route, meters.map(at)).map(({ distance }) => Math.round(distance));
  expect(along(500, 1500)).toEqual([500, 1500]);
  expect(along(500, 1500, 1000, 200)).toEqual([500, 1500, 3000, 3800]);
  // the turning point is passed once
  expect(along(2000)).toEqual([2000]);
  expect(along()).toEqual([]);
});

test('knows the climbing up to each point', () => {
  const { ascents, descents } = climbingOf(buildRoute([way([...climb, ...climb.toReversed().slice(1)])]))!;
  expect(ascents[0]).toBe(0);
  expect(ascents[5]).toBeCloseTo(50, 0);
  // over the top, only the meters down grow
  expect(ascents[15]).toBe(ascents[11]);
  expect(descents[5]).toBe(0);
  expect(descents[20]).toBeGreaterThan(descents[15]!);
});
