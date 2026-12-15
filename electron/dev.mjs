import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function waitForPort(port, host = '127.0.0.1', timeoutMs = 30_000) {
	const start = Date.now();
	return new Promise((resolve, reject) => {
		const attempt = () => {
			const socket = new net.Socket();
			socket.once('connect', () => {
				socket.destroy();
				resolve();
			});
			socket.once('error', () => {
				socket.destroy();
				if (Date.now() - start > timeoutMs) {
					reject(new Error(`Timed out waiting for port ${port}`));
					return;
				}
				setTimeout(attempt, 250);
			});
			socket.connect(port, host);
		};
		attempt();
	});
}

async function main() {
	// 1. Build electron main & preload scripts once before launching
	await new Promise((resolve, reject) => {
		const buildProc = spawn(process.execPath, [path.join(__dirname, 'build.mjs')], {
			cwd: rootDir,
			stdio: 'inherit',
		});
		buildProc.on('exit', (code) => {
			if (code === 0) resolve();
			else reject(new Error(`electron/build.mjs exited with code ${code}`));
		});
	});

	// 2. Start Vite dev server
	const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
	const viteProc = spawn(process.execPath, [viteBin, '--config', 'vite.desktop.config.ts'], {
		cwd: rootDir,
		stdio: 'inherit',
	});

	// 3. Start electron/build.mjs in watch mode
	const watchProc = spawn(process.execPath, [path.join(__dirname, 'build.mjs'), '--watch'], {
		cwd: rootDir,
		stdio: 'inherit',
	});

	const cleanup = () => {
		viteProc.kill();
		watchProc.kill();
	};
	process.on('SIGINT', cleanup);
	process.on('SIGTERM', cleanup);

	await waitForPort(5173);

	// 4. Launch Electron pointed at Vite dev server
	const electronCli = path.join(rootDir, 'node_modules', 'electron', 'cli.js');
	const electronProc = spawn(process.execPath, [electronCli, '.'], {
		cwd: rootDir,
		stdio: 'inherit',
		env: {
			...process.env,
			VITE_DEV_SERVER_URL: 'http://127.0.0.1:5173',
		},
	});

	electronProc.on('exit', (code) => {
		cleanup();
		process.exit(code ?? 0);
	});
}

main().catch((err) => {
	console.error('[desktop:dev] Failed:', err);
	process.exit(1);
});
