import { expect, test } from 'vitest';
import { check } from '../src/check.ts';
import { fixTypes } from '../src/fix.ts';
import { parseGpx } from '../src/gpx.ts';
import { GARMIN_TYPES, LABELS, RIDE_WITH_GPS_TYPES } from '../src/labels.ts';

const track = '<trk><type>cycling</type><trkseg><trkpt lat="1" lon="1"><ele>5</ele></trkpt><trkpt lat="1" lon="1.0001"><ele>5</ele></trkpt></trkseg></trk>';
const wpt = (content: string) => `<wpt lat="1" lon="1">${content}</wpt>`;
const file = (content: string) => `<?xml version="1.0"?>\n<gpx>${content}${track}</gpx>\n`;
const fixed = (content: string) => fixTypes(file(content)).text;

test('every label is one the service knows', () => {
  for (const { rideWithGps, garmin } of Object.values(LABELS)) {
    expect(RIDE_WITH_GPS_TYPES).toContain(rideWithGps);
    expect(GARMIN_TYPES).toContain(garmin);
  }
});

test('changes only the labels that are not known', () => {
  const before = wpt('<name>Camp</name><cmt>camping</cmt><sym>Campground</sym><type>camping</type>');
  expect(fixed(before)).toBe(file(before.replace('<type>camping', '<type>campsite')));
  const result = fixTypes(file(before));
  expect(result.changed).toEqual([[{ tag: 'type', from: 'camping', to: 'campsite' }]]);
  // afterwards there is nothing more to do, and nothing to find
  expect(fixTypes(result.text)).toMatchObject({ text: result.text, changed: [], unknown: [] });
  expect(check(parseGpx(result.text))).toEqual([]);
});

test('a label both know stays, also where another would fit better', () => {
  const lunch = wpt('<cmt>rest_stop</cmt><sym>Picnic Area</sym><type>food</type>');
  expect(fixTypes(file(lunch))).toMatchObject({ text: file(lunch), changed: [], unknown: [] });
});

test('adds missing labels from the symbol, in the order of the schema and on lines like the others', () => {
  const before = wpt('\n    <ele>3</ele>\n    <name>Tap</name>\n    <desc>Cold</desc>\n    <sym>Drinking Water</sym>\n  ');
  expect(fixed(before)).toBe(
    file(
      wpt(
        '\n    <ele>3</ele>\n    <name>Tap</name>\n    <cmt>water</cmt>\n    <desc>Cold</desc>\n    <sym>Drinking Water</sym>\n    <type>water</type>\n  ',
      ),
    ),
  );
  expect(fixed(wpt('<sym>Summit</sym><type/>'))).toBe(file(wpt('<cmt>summit</cmt><sym>Summit</sym><type>summit</type>')));
});

test('a comment that a person wrote stays', () => {
  const before = wpt('<cmt>Ask for the key</cmt><sym>Lodging</sym>');
  expect(fixed(before)).toBe(file(wpt('<cmt>Ask for the key</cmt><sym>Lodging</sym><type>shelter</type>')));
});

test('leaves unknown places alone and names them', () => {
  const before = wpt('<name>Odd &amp; new</name><type>riddle</type>');
  expect(fixTypes(file(before))).toMatchObject({ text: file(before), changed: [], unknown: ['Odd & new'], waypoints: 1 });
});

test('touches nothing outside the labels: extensions, comments, CDATA, prefixes', () => {
  const extension = '<extensions><x:type>camping</x:type><type>camping</type></extensions>';
  const before =
    `<!-- ${wpt('<cmt>water</cmt><type>tap</type>')} -->` +
    wpt(`<desc><![CDATA[<type>x</type> </wpt>]]></desc><cmt>water</cmt><type>tap</type>${extension}`);
  const result = fixTypes(file(before));
  expect(result.waypoints).toBe(1);
  expect(result.text).toBe(file(before.replace(`<type>tap</type>${extension}`, `<type>water</type>${extension}`)));
  const prefixed = '<g:gpx xmlns:g="x"><g:wpt lat="1" lon="1"><g:cmt>camping</g:cmt></g:wpt></g:gpx>';
  expect(fixTypes(prefixed).text).toBe(prefixed.replace('</g:cmt>', '</g:cmt><g:type>campsite</g:type>'));
});
