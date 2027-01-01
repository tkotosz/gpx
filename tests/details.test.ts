import { expect, test } from 'vitest';
import { detailsOf, detailsText, poisText } from '../src/details.ts';
import { parseGpx } from '../src/gpx.ts';

/** A way of 10 km to the east along the equator, up 100 m, with a point each kilometer. */
const point = (i: number, time = '') =>
  `<trkpt lat="0" lon="${(i * 1000) / 111195}"><ele>${200 + i * 10}</ele>${time}</trkpt>`;
const way = Array.from({ length: 11 }, (_, i) => point(i)).join('');
const gpx = (waypoints: string, points = way) =>
  parseGpx(`<gpx>${waypoints}<trk><name>Invented way</name><trkseg>${points}</trkseg></trk></gpx>`);
const waypoint = (km: number, name: string, kind: string, lat = 0) =>
  `<wpt lat="${lat}" lon="${(km * 1000) / 111195}"><name>${name}</name><cmt>${kind}</cmt></wpt>`;

test('prints the numbers and the waypoints in route order', () => {
  const file = gpx(waypoint(8, 'Shop', 'convenience_store') + waypoint(2.5, 'Tap', 'water') + waypoint(5, 'Tree', '', 0.002));
  expect(detailsText(detailsOf('way.gpx', file))).toBe(
    [
      'Invented way',
      'Distance   10.0 km',
      'Ascent     100 m      Descent  0 m',
      'Highest    300 m      Lowest   200 m',
      '',
      'Waypoints (3), with the climbing up to each',
      '  2.5 km  +25 m  water              Tap',
      '  5.0 km  +50 m  -                  Tree (222 m from the route)',
      '  8.0 km  +80 m  convenience store  Shop',
    ].join('\n'),
  );
});

test('tells how long a recording took, but not for a plan with one time everywhere', () => {
  const time = (clock: string) => `<time>2030-05-01T${clock}Z</time>`;
  const recording = detailsOf('a.gpx', gpx('', point(0, time('08:00:00')) + point(1, time('09:05:00'))));
  expect(recording.recorded).toEqual({ from: '2030-05-01T08:00:00Z', to: '2030-05-01T09:05:00Z', seconds: 3900 });
  expect(detailsText(recording)).toContain('1 h 05 min in total');
  expect(detailsOf('a.gpx', gpx('', point(0, time('08:00:00')) + point(1, time('08:00:00')))).recorded).toBeNull();
});

test('a file with only waypoints keeps their order', () => {
  const only = parseGpx(`<gpx>${waypoint(2, 'Second', '')}${waypoint(1, 'First', '')}</gpx>`);
  const details = detailsOf('points.gpx', only);
  expect(details).toMatchObject({ distance: null, ascent: null });
  expect(detailsText(details)).toBe('points.gpx\n\nWaypoints (2)\n  -  Second\n  -  First');
});

test('a name cannot send commands to the terminal', () => {
  const file = gpx(waypoint(1, 'Tap\u001b[2J\nhere', 'water'));
  expect(detailsText(detailsOf('a.gpx', file))).toContain('Tap [2J here');
});

test('prints the waypoints with their descriptions, broken between words', () => {
  const file = parseGpx(
    `<gpx><wpt lat="0" lon="0"><name>Tap</name><cmt>water</cmt><desc>Cold and clear, behind the church.
      Off in winter.</desc></wpt><wpt lat="1" lon="1"><name>Tree</name></wpt></gpx>`,
  );
  const details = detailsOf('points.gpx', file);
  expect(poisText(details, 24)).toBe(
    'points.gpx: 2 waypoints\n\nwater  Tap\n    Cold and clear,\n    behind the church.\n    Off in winter.\n\nTree',
  );
  expect(poisText(details)).toContain('    Cold and clear, behind the church.\n    Off in winter.');
});
