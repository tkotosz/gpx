#!/usr/bin/env node
import { chmod, readFile, realpath, rename, stat, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import { check, checkConnection, counted, findingsText, type Finding } from './check.ts';
import { detailsOf, detailsText, oneLine, poisText, type Details } from './details.ts';
import { fixTypes } from './fix.ts';
import { kilometers } from './format.ts';
import { parseGpx } from './gpx.ts';
import { gpxText, join, type Day } from './join.ts';
import { kindCalled, type Kind } from './kinds.ts';
import { buildRoute, totalsOf } from './route.ts';
import { notify, prepare, view, viewNothing } from './view.ts';

const USAGE = `Usage:
  gpx view [file.gpx]...              shows each file on a map in a window of its own
  gpx details [--json] <file.gpx>...  prints distance, climbing and a list of the waypoints
  gpx pois [--json] <file.gpx>...     prints the waypoints with their descriptions
  gpx check [--json] <file.gpx>...    looks for what Garmin or Ride with GPS would not show as meant
  gpx fix [--overwrite] <file.gpx>... gives waypoints the types that Garmin and Ride with GPS know
  gpx join -o <new.gpx> <file.gpx>... puts the days of a trip into one new file

Waypoints are in route order. --json prints everything there is as data.
gpx check takes the files as days that follow each other, and ends with 1 when there is a problem.

gpx fix writes a copy, route-fixed.gpx for route.gpx, or with --overwrite the file itself.

Options of gpx join:
  -o, --output <new.gpx>   the file to write; one that exists is never replaced
  --name <name>            the name of the route, else that of the new file
  --without <kinds>        leaves out waypoints, for example --without water,food,"bike shop"
  --route-only             leaves out all waypoints`;

/** The options each command takes, besides --help. */
const OPTIONS: Record<string, string[]> = {
  view: [],
  details: ['json'],
  pois: ['json'],
  check: ['json'],
  fix: ['overwrite'],
  join: ['output', 'name', 'without', 'route-only'],
};

/** An error in words. A missing file is the usual one, and Node's text for it is hard to read. */
function messageOf(error: unknown): string {
  const { code, path, message } = error as NodeJS.ErrnoException;
  if (code === 'ENOENT') return `there is no file ${path}`;
  if (code === 'EEXIST') return `${path} exists already, and is not replaced`;
  return message;
}

/** Does something with each file. One that fails is reported, and the others still go on. */
async function forEach(files: string[], action: (file: string) => Promise<void>): Promise<string[]> {
  const problems: string[] = [];
  for (const file of files) {
    try {
      await action(file);
    } catch (error) {
      problems.push(`${basename(file)}: ${messageOf(error)}`);
    }
  }
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exitCode = 1;
  return problems;
}

function wrongUse(message: string): never {
  console.error(`${message}\n\n${USAGE}`);
  process.exit(2);
}

function readArguments() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        json: { type: 'boolean' },
        overwrite: { type: 'boolean' },
        output: { type: 'string', short: 'o' },
        name: { type: 'string' },
        without: { type: 'string' },
        'route-only': { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
    });
  } catch (error) {
    return wrongUse((error as Error).message);
  }
}

async function readDay(file: string): Promise<Day> {
  return { file: basename(file), gpx: parseGpx(await readFile(file, 'utf8')) };
}

function kindsIn(list: string): Set<Kind> {
  return new Set(
    list.split(',').map((name) => kindCalled(name) ?? wrongUse(`"${name.trim()}" is not a kind of waypoint. gpx details shows them.`)),
  );
}

async function runView(files: string[]): Promise<void> {
  await prepare();
  if (files.length === 0) await viewNothing();
  const problems = await forEach(files, view);
  // opened by the desktop, nobody sees what was printed
  if (!process.stderr.isTTY) for (const problem of problems) await notify(problem);
}

async function runDetails(files: string[], textOf: (details: Details) => string, asJson: boolean): Promise<void> {
  const all: Details[] = [];
  await forEach(files, async (file) => {
    const { file: name, gpx } = await readDay(file);
    all.push(detailsOf(name, gpx));
  });
  // always a list, so that what reads it does not depend on the number of files
  if (asJson) console.log(JSON.stringify(all, null, 2));
  else if (all.length > 0) console.log(all.map(textOf).join('\n\n'));
}

async function runCheck(files: string[], asJson: boolean): Promise<void> {
  const all: { file: string; findings: Finding[] }[] = [];
  let before: Day | null = null;
  await forEach(files, async (file) => {
    const day = await readDay(file);
    all.push({ file: day.file, findings: [...(before ? checkConnection(before, day.gpx) : []), ...check(day.gpx)] });
    before = day;
  });
  if (asJson) console.log(JSON.stringify(all, null, 2));
  else if (all.length > 0) console.log(all.map(({ file, findings }) => findingsText(file, findings)).join('\n'));
  if (all.some(({ findings }) => findings.some(({ level }) => level === 'problem'))) process.exitCode = 1;
}

/** Replaces a file in one step, so that it is never half written. */
async function replaceFile(file: string, text: string): Promise<void> {
  const target = await realpath(file);
  const next = `${target}.new`;
  await writeFile(next, text, { flag: 'wx' });
  await chmod(next, (await stat(target)).mode);
  await rename(next, target);
}

async function runFix(files: string[], overwrite: boolean): Promise<void> {
  await forEach(files, async (file) => {
    let text: string;
    try {
      // as it is written back, a character that cannot be read would be lost
      text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await readFile(file));
    } catch (error) {
      if (error instanceof TypeError) throw new Error('only files in UTF-8 can be changed');
      throw error;
    }
    parseGpx(text);
    const { text: fixed, waypoints, changed, unknown } = fixTypes(text);
    const copy = `${file.replace(/\.gpx$/i, '')}-fixed.gpx`;
    if (changed.length > 0) await (overwrite ? replaceFile(file, fixed) : writeFile(copy, fixed, { flag: 'wx' }));

    const result = changed.length === 0 ? 'nothing to change' : `${changed.length} of ${waypoints} waypoints changed`;
    console.log(`${basename(file)}: ${result}${changed.length > 0 && !overwrite ? `, in ${copy}` : ''}`);
    for (const tag of ['type', 'cmt'] as const) {
      const ofTag = changed.flat().filter((change) => change.tag === tag);
      if (ofTag.length > 0) console.log(`  <${tag}>  ${counted(ofTag.map(({ from, to }) => `${from || 'none'} → ${to}`))}`);
    }
    if (unknown.length > 0) console.log(`  left as they are, of no known kind: ${unknown.map(oneLine).join('; ')}`);
  });
}

async function runJoin(files: string[], output: string, name: string | undefined, without: Set<Kind>, routeOnly: boolean) {
  // all or nothing: an overview with a day missing would look complete
  const days = await Promise.all(files.map(readDay));
  if (routeOnly) for (const day of days) day.gpx.waypoints = [];
  const { gpx, gaps } = join(days, name ?? basename(output).replace(/\.gpx$/i, ''), without);
  await writeFile(output, gpxText(gpx), { flag: 'wx' });

  for (const { before, after, meters } of gaps) {
    if (meters > 200) console.log(`${after} starts ${kilometers(meters)} from the end of ${before}: joined by a straight line`);
  }
  const length = totalsOf(buildRoute(gpx.segments)).distance;
  const original = days.reduce((sum, day) => sum + day.gpx.segments.flat().length, 0);
  console.log(
    `${output}: ${kilometers(length)}, ${gpx.waypoints.length} waypoints, ` +
      `${gpx.segments[0]!.length} of ${original} points`,
  );
}

const { values, positionals } = readArguments();
const [command = '', ...files] = positionals;
if (values.help) {
  console.log(USAGE);
  process.exit();
}
const allowed = OPTIONS[command] ?? wrongUse(command === '' ? 'What should be done?' : `There is no command "${command}".`);
for (const option of Object.keys(values)) {
  if (!allowed.includes(option)) wrongUse(`gpx ${command} has no option --${option}.`);
}
if (files.length === 0 && command !== 'view') wrongUse('Which file?');

if (command === 'view') {
  await runView(files);
} else if (command === 'details') {
  await runDetails(files, detailsText, values.json ?? false);
} else if (command === 'pois') {
  // a terminal gets lines that are easy to read; a file or another program gets each text whole
  const width = process.stdout.isTTY ? Math.min(process.stdout.columns, 100) : Infinity;
  await runDetails(files, (details) => poisText(details, width), values.json ?? false);
} else if (command === 'check') {
  await runCheck(files, values.json ?? false);
} else if (command === 'fix') {
  await runFix(files, values.overwrite ?? false);
} else if (command === 'join') {
  const { output = wrongUse('Which file should be written? Say it with -o.'), name, without } = values;
  const routeOnly = values['route-only'] ?? false;
  if (routeOnly && without !== undefined) wrongUse('--route-only leaves out all waypoints already, so --without says nothing more.');
  try {
    await runJoin(files, output, name, without === undefined ? new Set() : kindsIn(without), routeOnly);
  } catch (error) {
    console.error(`Nothing was written: ${messageOf(error)}`);
    process.exitCode = 1;
  }
}
