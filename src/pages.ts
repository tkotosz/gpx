import type { Gpx } from './gpx.ts';

// How the command hands a route to the window. All windows show the same page, because Chrome names an
// app window after its address, without the part after "?", and the desktop finds the icon by that name.
// A page opened from disk may not read other files, but it may load a script: the route is in one.

export type Preview = { fileName: string; gpx: Gpx };

export const PAGE = 'viewer.html';
const PARAMETER = 'route';
const ID = /^[\da-f]{16}$/;

export const routeFile = (id: string) => `${id}.js`;
export const routeScript = (preview: Preview) => `globalThis.preview = ${JSON.stringify(preview)};\n`;
export const addressOf = (page: string, id: string | null) => (id ? `${page}?${PARAMETER}=${id}` : page);

/** In the page: the route its address names, or null when it names none. */
export async function loadRoute(): Promise<Preview | null> {
  const id = new URLSearchParams(location.search).get(PARAMETER);
  if (id === null) return null;
  // only an ID, so that an address cannot make the page load any other script
  if (!ID.test(id)) throw new Error('This address is not one of a route.');
  await new Promise((done, failed) => {
    const script = document.createElement('script');
    script.addEventListener('load', done);
    script.addEventListener('error', () => failed(new Error('This preview was cleaned up. Open the GPX file again.')));
    script.src = routeFile(id);
    document.head.append(script);
  });
  return (globalThis as unknown as { preview: Preview }).preview;
}
