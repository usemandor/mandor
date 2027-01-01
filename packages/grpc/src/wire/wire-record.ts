import type { EventEmitter } from 'node:events';
import type { IncomingMessage } from 'node:http';
import { constants } from 'node:http2';
import type { Socket } from 'node:net';

import { FrameQueue } from './frame-queue.js';

/** What is read of the HTTP/2 stream and of the request to a proxy. */
export type WiredStream = EventEmitter & {
    destroyed: boolean;
    aborted: boolean;
    closed: boolean;
    destroy: () => unknown;
};
export type WiredRequest = EventEmitter & { method: string };

/** `application/grpc`, alone or with the suffix of what its messages are written in. */
const GRPC_TYPE = /^application\/grpc($|[+;])/i;

/**
 * What one call did on the network. gRPC says how a call ended, not who said so, nor what the
 * server had sent when it did: this is read from the sockets and the stream themselves.
 */
export class WireRecord {
    readonly frames: FrameQueue;
    /** Raw header pairs, empty until they arrive. */
    responseHeaders: readonly string[] = [];
    trailers: readonly string[] = [];
    httpStatus: number | undefined;
    contentType: string | undefined;
    encoding = 'identity';
    proxyStatus: number | undefined;
    /** Why no answer came from the proxy, in the words of Node. */
    proxyError: string | undefined;
    /** Whether any socket of the call got connected. */
    connected = false;
    private stream: WiredStream | undefined;
    private readonly sockets: Socket[] = [];
    private onStream: (() => void) | undefined;

    constructor(maxReceiveBytes: number) {
        this.frames = new FrameQueue(maxReceiveBytes);
    }

    /** Whether the call ever had a connection to go on. */
    get streamed(): boolean {
        return this.stream !== undefined;
    }

    /** Called once the call has a connection to go on. */
    whenStreaming(listener: () => void): void {
        this.onStream = listener;
    }

    addSocket(socket: Socket): void {
        this.sockets.push(socket);
        socket.once('connect', () => {
            this.connected = true;
        });
    }

    addProxyRequest(request: WiredRequest): void {
        if (request.method === 'CONNECT') {
            request.once('connect', (response: IncomingMessage) => {
                this.proxyStatus = response.statusCode;
            });
            request.once('error', (error: Error) => {
                this.proxyError = error.message;
            });
        }
    }

    addStream(stream: WiredStream): void {
        this.stream = stream;
        stream.on('response', (headers: Record<string, unknown>, flags: number, raw: string[]) => {
            this.readHeaders(headers, raw, (flags & constants.NGHTTP2_FLAG_END_STREAM) !== 0);
        });
        stream.on('trailers', (_headers: unknown, _flags: number, raw: string[]) => {
            this.trailers = raw;
        });
        stream.on('data', (chunk: Buffer) => {
            this.frames.write(chunk);
        });
        this.onStream?.();
    }

    /** Whether what was just written went out on a stream still standing. */
    isWritable(): boolean {
        return this.stream !== undefined && !this.stream.destroyed && !this.stream.aborted;
    }

    /** Whether what answered is not gRPC: its body is no message. */
    get foreign(): boolean {
        const grpc = this.httpStatus === 200 && GRPC_TYPE.test(this.contentType ?? '');

        return this.httpStatus !== undefined && !grpc;
    }

    /** The `grpc-status` the server sent, as it wrote it. */
    statusText(): string | undefined {
        const index = this.trailers.indexOf('grpc-status');

        return index === -1 ? undefined : this.trailers[index + 1];
    }

    /** The same as a number, `NaN` when it is not one. */
    serverStatus(): number | undefined {
        const text = this.statusText();

        if (text === undefined) {
            return undefined;
        }

        return /^\d+$/.test(text) ? Number(text) : Number.NaN;
    }

    /** Resolves when nothing more can arrive on the stream. */
    settled(): Promise<void> {
        const { stream } = this;

        if (stream === undefined || stream.closed) {
            return Promise.resolve();
        }

        return new Promise((resolve) => {
            stream.once('close', () => {
                resolve();
            });
        });
    }

    destroy(): void {
        this.stream?.destroy();

        for (const socket of this.sockets) {
            socket.destroy();
        }
    }

    private readHeaders(headers: Record<string, unknown>, raw: string[], trailing: boolean): void {
        this.httpStatus = Number(headers[':status']);
        this.contentType = headers['content-type'] as string | undefined;
        this.encoding = (headers['grpc-encoding'] as string | undefined) ?? 'identity';

        // A response that ends with its headers is its trailers.
        if (trailing) {
            this.trailers = raw;
        } else {
            this.responseHeaders = raw;
        }
    }
}
