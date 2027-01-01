import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build, type BuildOptions, type Plugin } from 'esbuild';

// Bundles the viewer into one page, dist/viewer.html. How a route gets into it: src/pages.ts.

const root = new URL('..', import.meta.url).pathname;
const options = {
  absWorkingDir: root,
  bundle: true,
  minify: true,
  write: false,
  format: 'esm',
  target: 'es2023',
  outdir: 'dist',
  legalComments: 'inline',
} satisfies BuildOptions;

const worker = await build({ ...options, entryPoints: ['maplibre-gl/dist/maplibre-gl-worker.mjs'] });

const workerAsText: Plugin = {
  name: 'maplibre-worker',
  setup({ onResolve, onLoad }) {
    onResolve({ filter: /^maplibre-worker$/ }, () => ({ path: 'worker', namespace: 'maplibre-worker' }));
    onLoad({ filter: /.*/, namespace: 'maplibre-worker' }, () => ({
      contents: worker.outputFiles[0]!.text,
      loader: 'text',
    }));
  },
};
const viewer = await build({ ...options, entryPoints: ['src/viewer/main.ts'], plugins: [workerAsText] });
const output = (extension: string) => viewer.outputFiles.find(({ path }) => path.endsWith(extension))!.text;

const template = await readFile(`${root}src/viewer/index.html`, 'utf8');
const icon = await readFile(`${root}src/viewer/icon.svg`);
const page = template
  .replace('/*ICON*/', () => icon.toString('base64'))
  .replace('/*STYLES*/', () => output('.css'))
  .replace('/*SCRIPT*/', () => output('.js').replaceAll('</script', '<\\/script'));
await mkdir(`${root}dist`, { recursive: true });
await writeFile(`${root}dist/viewer.html`, page);
console.log(`dist/viewer.html: ${Math.round(page.length / 1024)} KB`);
