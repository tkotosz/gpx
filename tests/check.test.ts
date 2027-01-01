import { expect, test } from 'vitest';
import { check, checkConnection, findingsText } from '../src/check.ts';
import { parseGpx } from '../src/gpx.ts';

const DEGREE = 111195;
/** A track along the equator with points at these meters. */
const track = (...meters: number[]) =>
  `<trk><trkseg>${meters.map((m) => `<trkpt lat="0" lon="${m / DEGREE}"><ele>10</ele></trkpt>`).join('')}</trkseg></trk>`;
const even = (to: number, from = 0) => Array.from({ length: (to - from) / 20 + 1 }, (_, i) => from + i * 20);
const waypoint = (meters: number, cmt: string, type: string, aside = 0) =>
  `<wpt lat="${aside / DEGREE}" lon="${meters / DEGREE}"><name>Place</name>` +
  `${cmt && `<cmt>${cmt}</cmt>`}${type && `<type>${type}</type>`}</wpt>`;
const gpx = (content: string) => parseGpx(`<gpx>${content}</gpx>`);
const textsOf = (content: string) => check(gpx(content)).map(({ level, text }) => `${level}: ${text}`);

test('a file with known types on the line has no problems', () => {
  const content = waypoint(100, 'viewpoint', 'overlook') + waypoint(200, 'water', 'water') + track(...even(1000));
  expect(textsOf(content)).toEqual([]);
  expect(findingsText('a.gpx', [])).toBe('a.gpx: no problems');
});

test('finds waypoints beside the line', () => {
  expect(textsOf(waypoint(500, 'water', 'water', 60) + track(...even(1000)))).toEqual([
    'problem: Place is 60 m beside the track at 0.5 km: Garmin leaves it out',
  ]);
});

test('counts the types that Garmin or Ride with GPS does not know', () => {
  const content = waypoint(0, 'viewpoint', 'viewpoint') + waypoint(20, 'danger', 'viewpoint') + waypoint(40, 'water', '');
  const texts = textsOf(content + track(...even(1000)));
  expect(texts).toHaveLength(3);
  expect(texts[0]).toMatch(/^problem: <type> is not .*Garmin.*: viewpoint \(2\)$/);
  expect(texts[1]).toBe('problem: <type> is missing on 1 of 3 waypoints');
  expect(texts[2]).toMatch(/^problem: <cmt> is not .*Ride with GPS.*: danger \(1\)$/);
});

test('notes long straight lines, but not in a track that has only few points', () => {
  expect(textsOf(track(...even(1000), ...even(4000, 3000)))).toEqual([
    'note: long straight lines, a ferry or a gap: 2.0 km at 1.0 km',
  ]);
  expect(textsOf(track(0, 1200, 2500, 3600))).toEqual([]);
});

test('notes an interrupted track and missing elevation', () => {
  expect(textsOf(track(...even(100)) + track(...even(400, 200)))).toEqual([
    'note: the track is interrupted: piece 2 starts 100 m from the end of piece 1',
  ]);
  expect(textsOf('<trk><trkseg><trkpt lat="0" lon="0"/><trkpt lat="0" lon="0.001"/></trkseg></trk>')).toEqual([
    'note: there is no elevation',
  ]);
});

test('notes days that do not connect', () => {
  const before = { file: 'day-1.gpx', gpx: gpx(track(0, 1000)) };
  expect(checkConnection(before, gpx(track(1100, 2000)))).toEqual([]);
  expect(checkConnection(before, gpx(track(4000, 5000)))).toEqual([
    { level: 'note', text: 'it starts 3.0 km from the end of day-1.gpx' },
  ]);
});
