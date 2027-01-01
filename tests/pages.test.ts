import { runInNewContext } from 'node:vm';
import { afterEach, expect, test, vi } from 'vitest';
import { addressOf, loadRoute, routeScript, type Preview } from '../src/pages.ts';

afterEach(() => vi.unstubAllGlobals());

test('a route survives the way through its script, whatever its names hold', () => {
  const preview: Preview = {
    fileName: '"; alert(1); "\u2028.gpx',
    gpx: { name: '</script>`${1}`', activity: null, segments: [[[1, 2, null], [3, 4, 5.5]]], waypoints: [], recorded: null },
  };
  const page: { preview?: Preview } = {};
  runInNewContext(routeScript(preview), page);
  expect(JSON.stringify(page.preview)).toBe(JSON.stringify(preview));
});

test('an address without a route is the empty map', async () => {
  expect(addressOf('file:///viewer.html', null)).toBe('file:///viewer.html');
  vi.stubGlobal('location', { search: '' });
  expect(await loadRoute()).toBeNull();
});

test('an address cannot name another script', async () => {
  vi.stubGlobal('location', { search: '?route=../../elsewhere' });
  await expect(loadRoute()).rejects.toThrow('not one of a route');
});
