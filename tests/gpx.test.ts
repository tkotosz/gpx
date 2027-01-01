import { expect, test } from 'vitest';
import { GpxError, parseGpx } from '../src/gpx.ts';

const gpx = (content: string) => `<?xml version="1.0"?><gpx version="1.1">${content}</gpx>`;

test('reads the pieces of a track, its name and the waypoints', () => {
  const result = parseGpx(
    gpx(`<metadata><author><name>Nobody</name></author></metadata>
      <wpt lat="10.5" lon="20.5"><name>Well &amp; bench</name><desc><![CDATA[Cold <water>]]></desc>
        <cmt>water</cmt><sym>Drinking Water</sym><type>spring</type></wpt>
      <trk><name>Invented loop</name><type>cycling</type>
        <trkseg><trkpt lat="10" lon="20"><ele>100.5</ele></trkpt><trkpt lon='20.1' lat='10.1'/></trkseg>
        <trkseg><trkpt lat="11" lon="21"><ele>1</ele></trkpt><trkpt lat="11.1" lon="21.1"><ele>-2</ele></trkpt></trkseg>
      </trk>`),
  );
  expect(result).toEqual({
    name: 'Invented loop',
    activity: 'cycling',
    segments: [
      [[20, 10, 100.5], [20.1, 10.1, null]],
      [[21, 11, 1], [21.1, 11.1, -2]],
    ],
    waypoints: [
      {
        lon: 20.5,
        lat: 10.5,
        name: 'Well & bench',
        description: 'Cold <water>',
        comment: 'water',
        symbol: 'Drinking Water',
        type: 'spring',
      },
    ],
    recorded: null,
  });
});

test('uses the route only when there is no track', () => {
  const route = '<rte><name>Way</name><rtept lat="1" lon="1"><name>Turn</name></rtept><rtept lat="2" lon="2"/></rte>';
  const track = '<trk><trkseg><trkpt lat="5" lon="5"/><trkpt lat="6" lon="6"/></trkseg></trk>';
  expect(parseGpx(gpx(route)).segments).toEqual([[[1, 1, null], [2, 2, null]]]);
  expect(parseGpx(gpx(route)).name).toBe('Way');
  expect(parseGpx(gpx(route + track)).segments).toEqual([[[5, 5, null], [6, 6, null]]]);
});

test('reads prefixed elements and skips comments and impossible positions', () => {
  const xml = `<g:gpx xmlns:g="x"><g:trk><g:trkseg><g:trkpt lat="1" lon="1"><g:ele>5</g:ele></g:trkpt>
    <!-- <g:trkpt lat="3" lon="3"/> --><g:trkpt lat="91" lon="1"/><g:trkpt lat="2" lon="2"/></g:trkseg></g:trk></g:gpx>`;
  expect(parseGpx(xml).segments).toEqual([[[1, 1, 5], [2, 2, null]]]);
});

test('a point name is not the name of the file', () => {
  const xml = gpx('<rte><rtept lat="1" lon="1"><name>Turn</name></rtept><rtept lat="2" lon="2"/></rte>');
  expect(parseGpx(xml).name).toBeNull();
});

test('says what is wrong with other files', () => {
  expect(() => parseGpx('<kml></kml>')).toThrow(GpxError);
  expect(() => parseGpx(gpx(''))).toThrow('no track, route or waypoints');
});
