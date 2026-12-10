import esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'dist-electron');
const companionDir = path.join(rootDir, 'chrome-companion');

const watch = process.argv.includes('--watch');

/** @type {import('esbuild').BuildOptions[]} */
const configs = [
	{
		entryPoints: [path.join(__dirname, 'main.ts')],
		outfile: path.join(outDir, 'main.cjs'),
		bundle: true,
		platform: 'node',
		format: 'cjs',
		target: 'node22',
		external: ['electron'],
		sourcemap: true,
	},
	{
		entryPoints: [path.join(__dirname, 'main-preload.ts')],
		outfile: path.join(outDir, 'main-preload.cjs'),
		bundle: true,
		platform: 'node',
		format: 'cjs',
		target: 'node22',
		external: ['electron'],
		sourcemap: true,
	},
	{
		entryPoints: [path.join(__dirname, 'guest-preload.ts')],
		outfile: path.join(outDir, 'guest-preload.cjs'),
		bundle: true,
		platform: 'browser',
		format: 'cjs',
		target: 'chrome130',
		external: ['electron'],
		alias: {
			'@': path.join(rootDir, 'src'),
		},
		sourcemap: true,
	},
	{
		entryPoints: [path.join(__dirname, 'cdp-runtime.ts')],
		outfile: path.join(outDir, 'cdp-runtime.iife.js'),
		bundle: true,
		platform: 'browser',
		format: 'iife',
		target: 'chrome130',
		alias: {
			'@': path.join(rootDir, 'src'),
		},
	},
	{
		entryPoints: [path.join(companionDir, 'content-bridge.ts')],
		outfile: path.join(companionDir, 'content-bridge.js'),
		bundle: true,
		platform: 'browser',
		format: 'iife',
		target: 'chrome130',
		alias: {
			'@': path.join(rootDir, 'src'),
		},
	},
];

async function run() {
	if (watch) {
		const contexts = await Promise.all(configs.map((cfg) => esbuild.context(cfg)));
		await Promise.all(contexts.map((ctx) => ctx.watch()));
		console.log('[electron/build] Watching electron & chrome-companion scripts...');
	} else {
		await Promise.all(configs.map((cfg) => esbuild.build(cfg)));
		console.log('[electron/build] Built electron & chrome-companion bundles');
	}
}

run().catch((err) => {
	console.error('[electron/build] Failed:', err);
	process.exit(1);
});
