import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import path from 'node:path';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
	plugins: [preact()],
	base: './',
	resolve: {
		alias: {
			'@': path.resolve(import.meta.dirname, 'src'),
			react: 'preact/compat',
			'react-dom/test-utils': 'preact/test-utils',
			'react-dom': 'preact/compat',
			'react/jsx-runtime': 'preact/jsx-runtime',
		},
	},
	define: {
		'process.env.APP_VERSION': JSON.stringify(pkg.version),
	},
	build: {
		outDir: 'dist-desktop',
		emptyOutDir: true,
	},
	server: {
		port: 5173,
		strictPort: true,
	},
});
