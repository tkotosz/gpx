import {
  type GeoJSONSource,
  LngLatBounds,
  MapLibreMap,
  Marker,
  NavigationControl,
  ScaleControl,
  setWorkerUrl,
  type StyleSpecification,
} from 'maplibre-gl';
import type { Feature } from 'geojson';
import workerSource from 'maplibre-worker';
import type { Gpx, Point } from '../gpx.ts';
import { kindOf } from '../kinds.ts';
import { directionAt, metersBetween, nearestTo, positionAt, type Route } from '../route.ts';
import { ICONS, type Icon } from './icons.ts';

// The page is a single file, so MapLibre's worker is carried in it as text.
setWorkerUrl(URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' })));

export type RouteMap = { show: (distance: number | null) => void; remove: () => void };

const OSM = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function rasterStyle(tiles: string[], maxzoom: number, attribution: string): StyleSpecification {
  return {
    version: 8,
    sources: { tiles: { type: 'raster', tiles, tileSize: 256, maxzoom, attribution } },
    layers: [{ id: 'tiles', type: 'raster', source: 'tiles' }],
  };
}

const STYLES: Record<string, string | StyleSpecification> = {
  Clean: 'https://tiles.openfreemap.org/styles/liberty',
  Cycling: rasterStyle(
    ['a', 'b', 'c'].map((s) => `https://${s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png`),
    20,
    `<a href="https://www.cyclosm.org">CyclOSM</a> | ${OSM}`,
  ),
  Hiking: rasterStyle(
    ['a', 'b', 'c'].map((s) => `https://${s}.tile.opentopomap.org/{z}/{x}/{y}.png`),
    17,
    `<a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA) | ${OSM}, SRTM`,
  ),
};
const FIRST_STYLE = 'Clean';
const REMEMBERED = 'gpx-preview.style';

/** What an empty map shows. */
const EUROPE: [number, number, number, number] = [-10, 36, 30, 60];

/** How close to the line the pointer has to be, in pixels. */
const HOVER_REACH = 25;
/** About how far apart the direction arrows are, and over how much of the line each is turned, in pixels. */
const ARROW_SPACING = 110;
const ARROW_REACH = 10;
/** Places closer than this many meters, such as the start and the finish of a loop, are shown as one. */
const SAME_PLACE = 50;

/** An arrow head, wider than the line, pointing east. */
function arrowImage(): ImageData {
  const size = 40;
  const context = Object.assign(document.createElement('canvas'), { width: size, height: size }).getContext('2d')!;
  context.lineJoin = 'round';
  context.moveTo(8, 6);
  context.lineTo(34, 20);
  context.lineTo(8, 34);
  context.closePath();
  context.strokeStyle = '#ffffff';
  context.lineWidth = 7;
  context.stroke();
  context.fillStyle = '#d6006c';
  context.fill();
  return context.getImageData(0, 0, size, size);
}

function addRoute(map: MapLibreMap, gpx: Gpx): void {
  map.addSource('route', {
    type: 'geojson',
    data: {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'MultiLineString',
        coordinates: gpx.segments.map((segment) => segment.map(([lon, lat]) => [lon, lat])),
      },
    },
  });
  const layout = { 'line-cap': 'round', 'line-join': 'round' } as const;
  map.addLayer({ id: 'route-edge', type: 'line', source: 'route', layout, paint: { 'line-color': '#fff', 'line-width': 8, 'line-opacity': 0.85 } });
  map.addLayer({ id: 'route', type: 'line', source: 'route', layout, paint: { 'line-color': '#d6006c', 'line-width': 4 } });
  // not just "arrow": OpenFreeMap's style has an image of that name
  map.addImage('route-arrow', arrowImage(), { pixelRatio: 2 });
  map.addSource('arrows', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({
    id: 'arrows',
    type: 'symbol',
    source: 'arrows',
    layout: {
      'icon-image': 'route-arrow',
      'icon-rotate': ['get', 'direction'],
      'icon-rotation-alignment': 'map',
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  });
}

/**
 * Puts arrows on the part of the route in view. MapLibre can repeat an icon along a line by itself, but
 * turns it like the one step it lies on, which in a dense track can point backwards.
 */
function placeArrows(map: MapLibreMap, route: Route): void {
  const source = map.getSource<GeoJSONSource>('arrows');
  if (!source) return;
  const view = map.getBounds();
  const metersPerPixel =
    (40075016.7 * Math.cos((map.getCenter().lat * Math.PI) / 180)) / (512 * 2 ** map.getZoom());
  // doubling steps: while zooming, arrows are added between the others instead of all moving
  const spacing = 2 ** Math.round(Math.log2(ARROW_SPACING * metersPerPixel));
  const features: Feature[] = [];
  for (let distance = spacing / 2; distance < route.distances.at(-1)!; distance += spacing) {
    const coordinates = positionAt(route, distance);
    if (!view.contains(coordinates)) continue;
    features.push({
      type: 'Feature',
      properties: { direction: directionAt(route, distance, ARROW_REACH * metersPerPixel) },
      geometry: { type: 'Point', coordinates },
    });
  }
  source.setData({ type: 'FeatureCollection', features });
}

function element(className: string, name = '', description = ''): HTMLElement {
  const marker = document.createElement('div');
  marker.className = className;
  if (name || description) {
    const label = document.createElement('span');
    label.append(name || description);
    if (name && description) {
      label.append(Object.assign(document.createElement('small'), { textContent: description }));
    }
    marker.append(label);
    marker.addEventListener('pointerenter', () => placeLabel(marker, label));
    marker.addEventListener('focus', () => placeLabel(marker, label));
  }
  return marker;
}

/** Keeps a marker's label inside the map: below the marker when there is more room, and not past the sides. */
function placeLabel(marker: HTMLElement, label: HTMLElement): void {
  const room = marker.closest('.maplibregl-map')!.getBoundingClientRect();
  const at = marker.getBoundingClientRect();
  const above = at.top - room.top;
  marker.classList.toggle('below', above < label.offsetHeight + 8 && room.bottom - at.bottom > above);
  const center = (at.left + at.right) / 2;
  const half = label.offsetWidth / 2 + 6;
  const shift = Math.max(0, room.left + half - center) - Math.max(0, center + half - room.right);
  label.style.marginLeft = `${shift}px`;
}

function addIcon(marker: HTMLElement, { shape, group }: Icon): void {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', shape);
  svg.append(path);
  marker.classList.add('icon', group);
  marker.prepend(svg);
}

function addMarkers(map: MapLibreMap, gpx: Gpx): void {
  const mark = (node: HTMLElement, lon: number, lat: number) =>
    new Marker({ element: node }).setLngLat([lon, lat]).addTo(map);

  const start = gpx.segments[0]?.[0];
  const finish = gpx.segments.at(-1)?.at(-1);
  const end = (className: string, name: string, point: Point) => {
    const node = element(`end ${className}`, name);
    // a waypoint in the same place covers the middle: then the end is a ring around it
    const isCovered = gpx.waypoints.some(({ lon, lat }) => metersBetween([lon, lat, null], point) < SAME_PLACE);
    node.classList.toggle('ring', isCovered);
    mark(node, point[0], point[1]);
  };
  if (start && finish) {
    if (metersBetween(start, finish) < SAME_PLACE) {
      end('both', 'Start and finish', start);
    } else {
      end('finish', 'Finish', finish);
      end('start', 'Start', start);
    }
  }
  for (const waypoint of gpx.waypoints) {
    const node = element('waypoint', waypoint.name, waypoint.description);
    const kind = kindOf(waypoint);
    if (kind) addIcon(node, ICONS[kind]);
    mark(node, waypoint.lon, waypoint.lat);
    node.tabIndex = 0;
  }
}

function boundsOf(gpx: Gpx): LngLatBounds {
  const bounds = new LngLatBounds();
  for (const segment of gpx.segments) for (const [lon, lat] of segment) bounds.extend([lon, lat]);
  // waypoints far from the line would make the route small
  if (gpx.segments.length === 0) for (const { lon, lat } of gpx.waypoints) bounds.extend([lon, lat]);
  return bounds.isEmpty() ? new LngLatBounds(EUROPE) : bounds;
}

/** Shows the route on a map, and tells `onHover` the distance nearest to the pointer (null when it is off the line). */
export function drawMap(
  container: HTMLElement,
  switcher: HTMLElement,
  notice: HTMLElement,
  gpx: Gpx,
  route: Route | null,
  onHover: (distance: number | null) => void,
): RouteMap {
  const remembered = localStorage.getItem(REMEMBERED) ?? '';
  let current = Object.hasOwn(STYLES, remembered) ? remembered : FIRST_STYLE;

  const map = new MapLibreMap({
    container,
    style: STYLES[current]!,
    bounds: boundsOf(gpx),
    fitBoundsOptions: { padding: 50, maxZoom: 16 },
    attributionControl: { compact: false },
  });
  map.addControl(new NavigationControl(), 'top-right');
  map.addControl(new ScaleControl(), 'bottom-left');
  map.on('style.load', () => {
    addRoute(map, gpx);
    if (route) placeArrows(map, route);
  });
  if (route) map.on('moveend', () => placeArrows(map, route));
  map.on('error', () => {
    notice.textContent = `Parts of the ${current} map could not be loaded. Check the connection, or try another style.`;
    notice.hidden = false;
  });
  addMarkers(map, gpx);

  const buttons = Object.keys(STYLES).map((name) => {
    const button = document.createElement('button');
    button.textContent = name;
    button.addEventListener('click', () => {
      if (name === current) return;
      current = name;
      localStorage.setItem(REMEMBERED, name);
      notice.hidden = true;
      // without a diff the style loads anew, and style.load adds the route to it again
      map.setStyle(STYLES[name]!, { diff: false });
      press();
    });
    return button;
  });
  const press = () => buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === current)));
  press();
  switcher.append(...buttons);

  const here = new Marker({ element: element('here') });
  if (route) {
    map.on('mousemove', ({ lngLat, point }) => {
      const { distance } = nearestTo(route, lngLat.lng, lngLat.lat);
      onHover(map.project(positionAt(route, distance)).dist(point) <= HOVER_REACH ? distance : null);
    });
    map.on('mouseout', () => onHover(null));
  }
  return {
    show(distance) {
      if (distance === null || !route) here.remove();
      else here.setLngLat(positionAt(route, distance)).addTo(map);
    },
    remove: () => map.remove(),
  };
}
