import { defineConfig } from 'wxt';
import preact from '@preact/preset-vite';
import pkg from './package.json';

export default defineConfig({
	srcDir: 'src',
	outDir: 'dist',
	vite: () => ({
		plugins: [preact() as any],
		react: 'preact/compat',
		'react-dom/test-utils': 'preact/test-utils',
		'react-dom': 'preact/compat',
		'react/jsx-runtime': 'preact/jsx-runtime',
		define: {
			'process.env.APP_VERSION': JSON.stringify(pkg.version),
		},
		build: {
			minify: 'terser',
			terserOptions: {
				compress: {
					drop_console: false,
					drop_debugger: false,
				},
			},
		},
	}),
	manifest: {
		name: 'IDB Studio',
		homepage_url: 'https://github.com/arya-nahak/idb-studio',
		action: {},
	},
	alias: {
		'@': process.cwd(),
	},
});
