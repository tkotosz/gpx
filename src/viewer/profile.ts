import { elevationAt, gradientAt, type Route } from '../route.ts';
import { kilometers, meters, percent } from '../format.ts';

export type Profile = { show: (distance: number | null) => void };

const MARGIN = { top: 24, right: 8, bottom: 20, left: 52 };
/** The smallest height of the chart in meters, so that a flat ride does not look like mountains. */
const SMALLEST_RANGE = 50;

/** A round step (1, 2 or 5 times a power of ten) that divides a range into at most `count` parts. */
function stepFor(range: number, count: number): number {
  const rough = range / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  return power * ([1, 2, 5].find((factor) => factor * power >= rough) ?? 10);
}

function ticks(from: number, to: number, count: number): number[] {
  const step = stepFor(to - from, count);
  const result: number[] = [];
  for (let tick = Math.ceil(from / step) * step; tick <= to; tick += step) result.push(tick);
  return result;
}

/** The points worth drawing: in each pixel column only the highest and the lowest. */
function visiblePoints(route: Route, elevations: Float64Array, columns: number): number[] {
  const total = route.distances.at(-1)!;
  const shown = [0];
  let i = 0;
  for (let column = 1; column <= columns; column++) {
    let low = i;
    let high = i;
    for (; i < elevations.length && route.distances[i]! <= (total * column) / columns; i++) {
      if (elevations[i]! < elevations[low]!) low = i;
      if (elevations[i]! > elevations[high]!) high = i;
    }
    if (i > Math.min(low, high)) shown.push(Math.min(low, high), Math.max(low, high));
  }
  shown.push(elevations.length - 1);
  return shown;
}

/** Draws the elevation profile, and tells `onHover` the distance under the pointer (null when it leaves). */
export function drawProfile(
  container: HTMLElement,
  route: Route,
  elevations: Float64Array,
  onHover: (distance: number | null) => void,
): Profile {
  const total = route.distances.at(-1)!;
  let lowest = Infinity;
  let highest = -Infinity;
  for (const elevation of elevations) {
    lowest = Math.min(lowest, elevation);
    highest = Math.max(highest, elevation);
  }
  const spare = Math.max(0, SMALLEST_RANGE - (highest - lowest)) / 2;
  lowest -= spare;
  highest += spare;

  let width = 0;
  let height = 0;
  const x = (distance: number) => MARGIN.left + (distance / total) * (width - MARGIN.left - MARGIN.right);
  const y = (elevation: number) =>
    height - MARGIN.bottom - ((elevation - lowest) / (highest - lowest)) * (height - MARGIN.top - MARGIN.bottom);

  container.innerHTML = `<svg role="img" aria-label="Elevation profile"><g></g>
    <g class="mark" visibility="hidden"><line class="cross"/><circle class="dot" r="5"/></g></svg><output hidden></output>`;
  const svg = container.querySelector('svg')!;
  const chart = svg.querySelector('g')!;
  const mark = svg.querySelector('.mark')!;
  const cross = svg.querySelector('.cross')!;
  const dot = svg.querySelector('.dot')!;
  const label = container.querySelector('output')!;
  let shown: number | null = null;

  function draw(): void {
    width = container.clientWidth;
    height = container.clientHeight;
    const plotWidth = width - MARGIN.left - MARGIN.right;
    if (plotWidth <= 0) return;

    const line = visiblePoints(route, elevations, Math.round(plotWidth))
      .map((i) => `${x(route.distances[i]!).toFixed(1)},${y(elevations[i]!).toFixed(1)}`)
      .join('L');
    const bottom = height - MARGIN.bottom;
    const heights = ticks(lowest, highest, 4).map(
      (tick) =>
        `<line class="grid" x1="${MARGIN.left}" x2="${width - MARGIN.right}" y1="${y(tick)}" y2="${y(tick)}"/>
         <text x="${MARGIN.left - 6}" y="${y(tick)}" dy="0.35em" text-anchor="end">${meters(tick)}</text>`,
    );
    const ways = ticks(0, total / 1000, Math.max(2, Math.floor(plotWidth / 110))).map((tick) => {
      const at = x(tick * 1000);
      // the last label would stick out on the right
      const anchor = at > width - 30 ? 'end' : 'middle';
      return `<text x="${at}" y="${height - 5}" text-anchor="${anchor}">${+tick.toFixed(3)} km</text>`;
    });
    chart.innerHTML = `${heights.join('')}${ways.join('')}
      <path class="area" d="M${x(0)},${bottom}L${line}L${x(total)},${bottom}Z"/>
      <path class="height" d="M${line}"/>`;
    show(shown);
  }

  function show(distance: number | null): void {
    shown = distance;
    label.hidden = distance === null;
    mark.setAttribute('visibility', distance === null ? 'hidden' : 'visible');
    if (distance === null) return;

    const elevation = elevationAt(route, distance)!;
    const gradient = gradientAt(route, distance);
    const at = x(distance);
    for (const [name, value] of Object.entries({ x1: at, x2: at, y1: MARGIN.top, y2: height - MARGIN.bottom })) {
      cross.setAttribute(name, String(value));
    }
    dot.setAttribute('cx', String(at));
    dot.setAttribute('cy', String(y(elevation)));
    label.textContent = [kilometers(distance), meters(elevation), gradient === null ? null : percent(gradient)]
      .filter(Boolean)
      .join(' · ');
    label.style.left = `${Math.max(0, Math.min(width - label.offsetWidth, at - label.offsetWidth / 2))}px`;
  }

  container.addEventListener('pointermove', (event) => {
    const part = (event.clientX - container.getBoundingClientRect().left - MARGIN.left) / (width - MARGIN.left - MARGIN.right);
    onHover(Math.min(1, Math.max(0, part)) * total);
  });
  container.addEventListener('pointerleave', () => onHover(null));
  new ResizeObserver(draw).observe(container);
  return { show };
}
