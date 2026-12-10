import crypto from 'node:crypto';
import http from 'node:http';
import type { Duplex } from 'node:stream';

const WS_MAGIC_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export class WsConnection {
	private buffer = Buffer.alloc(0);
	private fragmentedChunks: Buffer[] = [];
	private fragmentedOpcode = 0;
	private closed = false;

	constructor(
		private readonly socket: Duplex,
		private readonly onMessage: (text: string) => void,
		private readonly onClose: () => void
	) {
		socket.on('data', (chunk: Buffer) => this.handleData(chunk));
		socket.on('close', () => this.cleanup());
		socket.on('error', () => this.cleanup());
	}

	send(text: string) {
		if (this.closed || this.socket.destroyed) return;
		const payload = Buffer.from(text, 'utf8');
		const frame = encodeFrame(0x81, payload);
		this.socket.write(frame);
	}

	close() {
		if (this.closed) return;
		if (!this.socket.destroyed) {
			this.socket.write(encodeFrame(0x88, Buffer.alloc(0)));
			this.socket.end();
		}
		this.cleanup();
	}

	private cleanup() {
		if (this.closed) return;
		this.closed = true;
		this.onClose();
	}

	private handleData(chunk: Buffer) {
		this.buffer = Buffer.concat([this.buffer, chunk]);

		while (this.buffer.length >= 2) {
			const firstByte = this.buffer[0]!;
			const secondByte = this.buffer[1]!;
			const fin = (firstByte & 0x80) !== 0;
			const opcode = firstByte & 0x0f;
			const masked = (secondByte & 0x80) !== 0;
			let payloadLen = secondByte & 0x7f;
			let offset = 2;

			if (payloadLen === 126) {
				if (this.buffer.length < 4) return;
				payloadLen = this.buffer.readUInt16BE(2);
				offset = 4;
			} else if (payloadLen === 127) {
				if (this.buffer.length < 10) return;
				const bigLen = this.buffer.readBigUInt64BE(2);
				if (bigLen > BigInt(64 * 1024 * 1024)) {
					this.close();
					return;
				}
				payloadLen = Number(bigLen);
				offset = 10;
			}

			const maskLen = masked ? 4 : 0;
			if (this.buffer.length < offset + maskLen + payloadLen) return;

			let payload = this.buffer.subarray(offset + maskLen, offset + maskLen + payloadLen);
			if (masked) {
				const maskKey = this.buffer.subarray(offset, offset + 4);
				const unmasked = Buffer.allocUnsafe(payloadLen);
				for (let i = 0; i < payloadLen; i++) {
					unmasked[i] = payload[i]! ^ maskKey[i % 4]!;
				}
				payload = unmasked;
			}

			this.buffer = this.buffer.subarray(offset + maskLen + payloadLen);

			if (opcode === 0x08) {
				this.close();
				return;
			}
			if (opcode === 0x09) {
				if (!this.socket.destroyed) {
					this.socket.write(encodeFrame(0x8a, payload));
				}
				continue;
			}
			if (opcode === 0x0a) {
				continue;
			}

			if (opcode === 0x01 || opcode === 0x02) {
				if (fin) {
					this.onMessage(payload.toString('utf8'));
				} else {
					this.fragmentedOpcode = opcode;
					this.fragmentedChunks = [payload];
				}
			} else if (opcode === 0x00 && this.fragmentedOpcode !== 0) {
				this.fragmentedChunks.push(payload);
				if (fin) {
					const full = Buffer.concat(this.fragmentedChunks);
					this.fragmentedChunks = [];
					this.fragmentedOpcode = 0;
					this.onMessage(full.toString('utf8'));
				}
			}
		}
	}
}

function encodeFrame(firstByte: number, payload: Buffer): Buffer {
	const len = payload.length;
	let header: Buffer;
	if (len < 126) {
		header = Buffer.allocUnsafe(2);
		header[0] = firstByte;
		header[1] = len;
	} else if (len <= 0xffff) {
		header = Buffer.allocUnsafe(4);
		header[0] = firstByte;
		header[1] = 126;
		header.writeUInt16BE(len, 2);
	} else {
		header = Buffer.allocUnsafe(10);
		header[0] = firstByte;
		header[1] = 127;
		header.writeBigUInt64BE(BigInt(len), 2);
	}
	return Buffer.concat([header, payload]);
}

export function createLocalWsServer(
	port: number,
	onConnection: (conn: WsConnection) => void
): Promise<http.Server> {
	return new Promise((resolve, reject) => {
		const server = http.createServer((_req, res) => {
			res.writeHead(200, { 'content-type': 'text/plain' });
			res.end('IDB Desktop View Extension Bridge');
		});

		server.on('upgrade', (req, socket) => {
			const key = req.headers['sec-websocket-key'];
			if (!key || typeof key !== 'string') {
				socket.destroy();
				return;
			}

			const accept = crypto
				.createHash('sha1')
				.update(key + WS_MAGIC_GUID)
				.digest('base64');

			socket.write(
				[
					'HTTP/1.1 101 Switching Protocols',
					'Upgrade: websocket',
					'Connection: Upgrade',
					`Sec-WebSocket-Accept: ${accept}`,
					'\r\n',
				].join('\r\n')
			);

			let messageHandler: (text: string) => void = () => {};
			let closeHandler: () => void = () => {};

			const conn = new WsConnection(
				socket,
				(msg) => messageHandler(msg),
				() => closeHandler()
			);

			// Attach handlers synchronously in onConnection before data arrives
			(conn as any)._setHandlers = (
				onMsg: (text: string) => void,
				onCls: () => void
			) => {
				messageHandler = onMsg;
				closeHandler = onCls;
			};

			onConnection(conn);
		});

		server.once('error', reject);
		server.listen(port, '127.0.0.1', () => {
			server.removeListener('error', reject);
			resolve(server);
		});
	});
}
