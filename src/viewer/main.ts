import 'maplibre-gl/dist/maplibre-gl.css';
import './style.css';
import { parseGpx, type Gpx } from '../gpx.ts';
import { loadRoute, type Preview } from '../pages.ts';
import { buildRoute, totalsOf, type Route } from '../route.ts';
import { kilometers, meters } from '../format.ts';
import { drawMap, type RouteMap } from './map.ts';
import { drawProfile, type Profile } from './profile.ts';

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

/** An element emptied of what the last route left in it, its listeners too. */
function fresh(selector: string): HTMLElement {
  const old = find(selector);
  const copy = old.cloneNode(false) as HTMLElement;
  old.replaceWith(copy);
  return copy;
}

function numbersOf(gpx: Gpx, route: Route | null): [name: string, value: string][] {
  const numbers: [string, string][] = [];
  if (route) {
    const { distance, climb } = totalsOf(route);
    numbers.push(['Distance', kilometers(distance)]);
    if (climb) {
      numbers.push(
        ['Ascent', meters(climb.ascent)],
        ['Descent', meters(climb.descent)],
        ['Highest', meters(climb.highest)],
        ['Lowest', meters(climb.lowest)],
      );
    } else {
      numbers.push(['Elevation', 'not in this file']);
    }
  }
  if (gpx.waypoints.length > 0) numbers.push(['Waypoints', String(gpx.waypoints.length)]);
  return numbers;
}

const NOTHING: Gpx = { name: null, activity: null, segments: [], waypoints: [], recorded: null };
let map: RouteMap | null = null;

/** Shows a route in place of the one before, or an empty map. */
function show(preview: Preview | null): void {
  const gpx = preview?.gpx ?? NOTHING;
  const route = gpx.segments.length > 0 ? buildRoute(gpx.segments) : null;

  find('#empty').hidden = preview !== null;
  find('#panel').hidden = preview === null;
  if (preview) {
    const title = gpx.name ?? preview.fileName;
    document.title = title;
    find('h1').textContent = title;
    find('h1').title = preview.fileName;
    find('#totals').replaceChildren(
      ...numbersOf(gpx, route).map(([name, value]) => {
        const pair = document.createElement('div');
        pair.append(
          Object.assign(document.createElement('dt'), { textContent: name }),
          Object.assign(document.createElement('dd'), { textContent: value }),
        );
        return pair;
      }),
    );
  }

  map?.remove();
  const parts: (RouteMap | Profile)[] = [];
  const point = (distance: number | null) => parts.forEach((part) => part.show(distance));
  // the profile first: it takes its room before the map fits the route into what is left
  const profile = fresh('#profile');
  const elevations = route?.elevations;
  profile.hidden = !elevations || route.distances.at(-1) === 0;
  if (elevations && !profile.hidden) parts.push(drawProfile(profile, route, elevations, point));
  const notice = find('#notice');
  notice.hidden = true;
  map = drawMap(fresh('#map'), fresh('#styles'), notice, gpx, route, point);
  parts.push(map);
}

function say(message: string): void {
  find('#notice').textContent = message;
  find('#notice').hidden = false;
}

async function open(file: File | undefined): Promise<void> {
  if (!file) return;
  try {
    show({ fileName: file.name, gpx: parseGpx(await file.text()) });
  } catch (error) {
    say(`${file.name}: ${error instanceof Error ? error.message : error}`);
  }
}

const input = find<HTMLInputElement>('#file');
input.addEventListener('change', () => {
  void open(input.files?.[0]);
  // so that picking the same file again counts as a change
  input.value = '';
});
for (const button of document.querySelectorAll('button.open')) button.addEventListener('click', () => input.click());

// without these the browser would leave the page and show the dropped file as text
document.addEventListener('dragover', (event) => {
  event.preventDefault();
  document.body.classList.add('dropping');
});
document.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) document.body.classList.remove('dropping');
});
document.addEventListener('drop', (event) => {
  event.preventDefault();
  document.body.classList.remove('dropping');
  void open(event.dataTransfer?.files[0]);
});

try {
  show(await loadRoute());
} catch (error) {
  show(null);
  say(error instanceof Error ? error.message : String(error));
}
