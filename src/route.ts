import type { Point } from './gpx.ts';

export type Route = {
  points: Point[];
  /** Meters from the start to each point. */
  distances: Float64Array;
  /** Smoothed elevation at each point, or null when the file has none. */
  elevations: Float64Array | null;
  /** Indexes of the points that begin a piece. The step to them is a jump, not part of the way. */
  starts: Set<number>;
};

/** Meters climbed from the start to each point, and the meters gone down again. */
export type Climbing = { ascents: Float64Array; descents: Float64Array };

export type Totals = {
  distance: number;
  climb: { ascent: number; descent: number; highest: number; lowest: number } | null;
};

const EARTH_RADIUS = 6371008.8;
const RADIANS = Math.PI / 180;

/** Elevation is averaged over this many meters to each side, which removes the noise of GPS and map data. */
const SMOOTHING = 25;
/** Ups and downs smaller than this many meters are not counted as climbing. */
const SMALLEST_CLIMB = 1;

export function metersBetween(a: Point, b: Point): number {
  const dLat = (b[1] - a[1]) * RADIANS;
  const dLon = (b[0] - a[0]) * RADIANS;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * RADIANS) * Math.cos(b[1] * RADIANS) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function buildRoute(segments: Point[][]): Route {
  const points = segments.flat();
  const starts = new Set<number>();
  let next = 0;
  for (const segment of segments) {
    starts.add(next);
    next += segment.length;
  }
  const distances = new Float64Array(points.length);
  for (let i = 1; i < points.length; i++) {
    distances[i] = distances[i - 1]! + (starts.has(i) ? 0 : metersBetween(points[i - 1]!, points[i]!));
  }
  const raw = filledElevations(points, distances);
  return { points, distances, elevations: raw && smooth(raw, distances), starts };
}

/** Elevations with gaps filled from their neighbors. Null when there are none, or all are 0 (not known). */
function filledElevations(points: Point[], distances: Float64Array): Float64Array | null {
  if (!points.some((point) => point[2])) return null;
  const filled = new Float64Array(points.length);
  let previous = -1;
  for (let i = 0; i < points.length; i++) {
    const ele = points[i]![2];
    if (ele === null) continue;
    filled[i] = ele;
    for (let gap = previous + 1; gap < i; gap++) {
      const before = previous < 0 ? ele : filled[previous]!;
      const span = previous < 0 ? 0 : distances[i]! - distances[previous]!;
      const part = span > 0 ? (distances[gap]! - distances[previous]!) / span : 0;
      filled[gap] = before + (ele - before) * part;
    }
    previous = i;
  }
  return filled.fill(filled[previous]!, previous + 1);
}

/** The average of the elevation line within SMOOTHING meters of each point, however the points are spaced. */
function smooth(elevations: Float64Array, distances: Float64Array): Float64Array {
  const n = elevations.length;
  const total = distances[n - 1]!;
  // area[i]: the area under the elevation line up to point i
  const area = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    area[i] = area[i - 1]! + ((elevations[i]! + elevations[i - 1]!) / 2) * (distances[i]! - distances[i - 1]!);
  }
  const areaAt = (distance: number) => {
    const i = indexBefore(distances, distance);
    const step = distance - distances[i]!;
    return area[i]! + ((elevations[i]! + valueAt(distances, elevations, distance)) / 2) * step;
  };
  return elevations.map((elevation, i) => {
    // the same reach on both sides, so that the ends keep their own elevation
    const reach = Math.min(SMOOTHING, distances[i]!, total - distances[i]!);
    if (reach <= 0) return elevation;
    return (areaAt(distances[i]! + reach) - areaAt(distances[i]! - reach)) / (2 * reach);
  });
}

export function climbingOf({ elevations }: Route): Climbing | null {
  if (!elevations) return null;
  const ascents = new Float64Array(elevations.length);
  const descents = new Float64Array(elevations.length);
  // the elevation the next up or down is measured from: it follows only changes that are big enough
  let base = elevations[0]!;
  for (let i = 1; i < elevations.length; i++) {
    const change = elevations[i]! - base;
    const counts = Math.abs(change) >= SMALLEST_CLIMB;
    ascents[i] = ascents[i - 1]! + (counts ? Math.max(0, change) : 0);
    descents[i] = descents[i - 1]! + (counts ? Math.max(0, -change) : 0);
    if (counts) base = elevations[i]!;
  }
  return { ascents, descents };
}

export function totalsOf(route: Route): Totals {
  const distance = route.distances.at(-1) ?? 0;
  const climbing = climbingOf(route);
  if (!route.elevations || !climbing) return { distance, climb: null };
  let highest = -Infinity;
  let lowest = Infinity;
  for (const elevation of route.elevations) {
    highest = Math.max(highest, elevation);
    lowest = Math.min(lowest, elevation);
  }
  return {
    distance,
    climb: { ascent: climbing.ascents.at(-1)!, descent: climbing.descents.at(-1)!, highest, lowest },
  };
}

/** The index of the last point at or before a distance, and never the very last point. */
export function indexBefore(distances: Float64Array, distance: number): number {
  let low = 0;
  let high = Math.max(0, distances.length - 2);
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (distances[middle]! <= distance) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** A value known at each point, at any distance between them. */
export function valueAt(distances: Float64Array, values: Float64Array, distance: number): number {
  const i = indexBefore(distances, distance);
  const step = distances[i + 1]! - distances[i]!;
  const part = step > 0 ? Math.min(1, Math.max(0, (distance - distances[i]!) / step)) : 0;
  return values[i]! + (values[i + 1]! - values[i]!) * part;
}

export function elevationAt(route: Route, distance: number): number | null {
  return route.elevations && valueAt(route.distances, route.elevations, distance);
}

/** How steep the way is around a distance, in percent, over 100 meters. */
export function gradientAt(route: Route, distance: number): number | null {
  const total = route.distances.at(-1)!;
  const from = Math.max(0, distance - 50);
  const to = Math.min(total, distance + 50);
  if (!route.elevations || to <= from) return null;
  return ((elevationAt(route, to)! - elevationAt(route, from)!) / (to - from)) * 100;
}

export function positionAt(route: Route, distance: number): [lon: number, lat: number] {
  const i = indexBefore(route.distances, distance);
  const [a, b] = [route.points[i]!, route.points[i + 1]!];
  const step = route.distances[i + 1]! - route.distances[i]!;
  const part = step > 0 ? Math.min(1, Math.max(0, (distance - route.distances[i]!) / step)) : 0;
  return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
}

/**
 * The direction of travel around a distance, in degrees clockwise from east. It is taken over `reach`
 * meters to both sides, because single steps of a recorded track often point anywhere.
 */
export function directionAt(route: Route, distance: number, reach: number): number {
  const from = positionAt(route, Math.max(0, distance - reach));
  const to = positionAt(route, Math.min(route.distances.at(-1)!, distance + reach));
  const east = (to[0] - from[0]) * Math.cos(from[1] * RADIANS);
  return -Math.atan2(to[1] - from[1], east) / RADIANS;
}

/** A place on the way: its distance from the start, and how far some position is from it, in meters. */
export type Place = { distance: number; away: number };

/** The place nearest to a position on the step that ends in point `i`. */
function nearestOnStep(route: Route, i: number, lon: number, lat: number, scale: number): Place {
  const a = route.points[i - 1]!;
  const b = route.points[i]!;
  const ax = (a[0] - lon) * scale;
  const ay = a[1] - lat;
  const dx = (b[0] - a[0]) * scale;
  const dy = b[1] - a[1];
  const length = dx * dx + dy * dy;
  const part = length > 0 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / length)) : 0;
  const from = route.distances[i - 1]!;
  return {
    distance: from + (route.distances[i]! - from) * part,
    away: Math.hypot(ax + dx * part, ay + dy * part) * EARTH_RADIUS * RADIANS,
  };
}

/** The place on the way nearest to a position. */
export function nearestTo(route: Route, lon: number, lat: number): Place {
  const scale = Math.cos(lat * RADIANS);
  let best: Place = { distance: 0, away: Infinity };
  for (let i = 1; i < route.points.length; i++) {
    if (route.starts.has(i)) continue;
    const place = nearestOnStep(route, i, lon, lat, scale);
    if (place.away < best.away) best = place;
  }
  return best;
}

/** Passing a position this much farther off than the nearest time still counts as passing it, in meters. */
const SAME_PASS = 15;

/** Every time the way passes a position: more than one on a stretch there and back. */
function passesOf(route: Route, lon: number, lat: number): Place[] {
  const scale = Math.cos(lat * RADIANS);
  const reach = nearestTo(route, lon, lat).away + SAME_PASS;
  const passes: Place[] = [];
  let isNear = false;
  for (let i = 1; i < route.points.length; i++) {
    const place = route.starts.has(i) ? null : nearestOnStep(route, i, lon, lat, scale);
    if (place && place.away <= reach) {
      if (!isNear) passes.push(place);
      else if (place.away < passes.at(-1)!.away) passes[passes.length - 1] = place;
      isNear = true;
    } else {
      isNear = false;
    }
  }
  return passes;
}

/**
 * Where on the way each of a list of positions is. When the way passes one several times, the order of
 * the list decides: the passes are chosen so that the list runs backwards as rarely as possible.
 */
export function placesAlong(route: Route, positions: { lon: number; lat: number }[]): Place[] {
  type Choice = { place: Place; backwards: number; before: Choice | null };
  let choices: Choice[] = [];
  for (const { lon, lat } of positions) {
    const last = choices;
    choices = passesOf(route, lon, lat).map((place) => {
      let best: Choice = { place, backwards: 0, before: null };
      for (const before of last) {
        const backwards = before.backwards + (before.place.distance > place.distance ? 1 : 0);
        if (!best.before || backwards < best.backwards) best = { place, backwards, before };
      }
      return best;
    });
  }
  const places: Place[] = [];
  let choice = choices.reduce<Choice | null>((best, c) => (best && best.backwards <= c.backwards ? best : c), null);
  for (; choice; choice = choice.before) places.unshift(choice.place);
  return places;
}
