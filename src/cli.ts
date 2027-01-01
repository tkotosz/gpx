#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import { detailsOf, detailsText, poisText, type Details } from './details.ts';
import { parseGpx } from './gpx.ts';
import { notify, prepare, view, viewNothing } from './view.ts';

const USAGE = `Usage:
  gpx view [file.gpx]...              shows each file on a map in a window of its own
  gpx details [--json] <file.gpx>...  prints distance, climbing and a list of the waypoints
  gpx pois [--json] <file.gpx>...     prints the waypoints with their descriptions

Waypoints are in route order. --json prints everything there is, with either command.`;

/** Does something with each file. One that fails is reported, and the others still go on. */
async function forEach(files: string[], action: (file: string) => Promise<void>): Promise<string[]> {
  const problems: string[] = [];
  for (const file of files) {
    try {
      await action(file);
    } catch (error) {
      problems.push(`${basename(file)}: ${error instanceof Error ? error.message : error}`);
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
      options: { json: { type: 'boolean', default: false }, help: { type: 'boolean', short: 'h', default: false } },
    });
  } catch (error) {
    return wrongUse((error as Error).message);
  }
}

const { values, positionals } = readArguments();
const [command, ...files] = positionals;

if (values.help) {
  console.log(USAGE);
} else if (command === 'view') {
  if (values.json) wrongUse('--json is for gpx details and gpx pois.');
  await prepare();
  if (files.length === 0) await viewNothing();
  const problems = await forEach(files, view);
  if (!process.stderr.isTTY) for (const problem of problems) await notify(problem);
} else if (command === 'details' || command === 'pois') {
  if (files.length === 0) wrongUse('Which file?');
  const all: Details[] = [];
  await forEach(files, async (file) => {
    all.push(detailsOf(basename(file), parseGpx(await readFile(file, 'utf8'))));
  });
  // always a list, so that what reads it does not depend on the number of files
  if (values.json) console.log(JSON.stringify(all, null, 2));
  else if (all.length > 0) {
    // a terminal gets lines that are easy to read; a file or another program gets each text whole
    const width = process.stdout.isTTY ? Math.min(process.stdout.columns, 100) : Infinity;
    const print = command === 'details' ? detailsText : (details: Details) => poisText(details, width);
    console.log(all.map(print).join('\n\n'));
  }
} else {
  wrongUse(command === undefined ? 'What should be done?' : `There is no command "${command}".`);
}
