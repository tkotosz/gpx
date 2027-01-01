import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseGpx } from './gpx.ts';
import { addressOf, PAGE, routeFile, routeScript } from './pages.ts';

const VIEWER = fileURLToPath(new URL('../dist/viewer.html', import.meta.url));
const PAGES = join(process.env['XDG_CACHE_HOME'] || join(homedir(), '.cache'), 'gpx-preview');
const KEPT_FOR = 24 * 60 * 60 * 1000;
/** Browsers that can show a page as an app: a window of its own, without tabs. */
const BROWSERS = ['google-chrome-stable', 'google-chrome', 'chromium'];

/** Starts a program on its own, so that this one can end. */
function start(program: string, ...args: string[]): Promise<void> {
  return new Promise((done, failed) => {
    const child = spawn(program, args, { detached: true, stdio: 'ignore' });
    child.on('error', failed);
    child.on('spawn', () => {
      child.unref();
      done();
    });
  });
}

async function removeOldRoutes(): Promise<void> {
  for (const name of await readdir(PAGES)) {
    const file = join(PAGES, name);
    if (Date.now() - (await stat(file)).mtimeMs > KEPT_FOR) await rm(file);
  }
}

/** Opens the viewer in a window of its own, with a route or empty. */
async function openWindow(id: string | null): Promise<void> {
  const address = addressOf(pathToFileURL(join(PAGES, PAGE)).href, id);
  for (const browser of BROWSERS) {
    try {
      return await start(browser, `--app=${address}`);
    } catch {
      // not installed: try the next
    }
  }
  await start('xdg-open', address);
}

/** Shows a GPX file in a new window. */
export async function view(file: string): Promise<void> {
  const path = resolve(file);
  const gpx = parseGpx(await readFile(path, 'utf8'));
  // the same file gets the same ID, so opening it again does not pile up copies
  const id = createHash('sha256').update(path).digest('hex').slice(0, 16);
  await writeFile(join(PAGES, routeFile(id)), routeScript({ fileName: basename(path), gpx }), { mode: 0o600 });
  await openWindow(id);
}

/** Shows an empty map, for a file to be dropped on. */
export const viewNothing = () => openWindow(null);

export async function prepare(): Promise<void> {
  await mkdir(PAGES, { recursive: true, mode: 0o700 });
  await removeOldRoutes();
  await copyFile(VIEWER, join(PAGES, PAGE));
}

/** For when the command was started by the desktop, where nobody sees its output. */
export const notify = (message: string) =>
  start('notify-send', '--app-name=GPX Preview', 'GPX Preview', message).catch(() => {});
