import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { startInProcessScriptWorker } from '@mandor/runner/testing/script-worker';

import type { CliIo, Output, Tone } from '../../../src/cli/cli-io.js';

/** What a terminal is sent to erase a line, kept among the text where it was sent. */
export const ERASE = '\r\u001B[2K';

/** A stream that keeps what it was told; `tones` keeps which tone painted which text. */
export type Captured = Output & { text: () => string; tones: [Tone, string][] };

/** A pipe, unless a test asks for the terminal a person watches with `live`. */
export function captured(fields: Partial<Pick<Output, 'live' | 'columns'>> = {}): Captured {
    const chunks: string[] = [];
    const tones: [Tone, string][] = [];

    return {
        write: (text) => {
            chunks.push(text);
        },
        paint: (tone, text) => {
            tones.push([tone, text]);

            return text;
        },
        live: false,
        columns: () => 80,
        erase: () => {
            chunks.push(ERASE);
        },
        text: () => chunks.join(''),
        tones,
        ...fields,
    };
}

/** The whole program with no process of its own: its arguments, two streams and a test engine. */
export type TestIo = { io: CliIo; out: Captured; err: Captured };

/** No origin is known unless a test hands the folder of its fixture. */
const NO_APP_DATA = join(tmpdir(), 'mandor-cli-no-app-data');

export function testIo(argv: readonly string[], fields: Partial<CliIo> = {}): TestIo {
    const out = captured();
    const err = captured();

    return {
        out,
        err,
        io: {
            argv,
            env: {},
            out,
            err,
            signal: new AbortController().signal,
            appData: NO_APP_DATA,
            startChain: (options) => startInProcessScriptWorker(options),
            stdin: () => Promise.reject(new Error('This test hands no stdin.')),
            stdinStream: () => {
                throw new Error('This test hands no stdin stream.');
            },
            mcpWire: () => {
                throw new Error('This test hands no MCP wire.');
            },
            version: '1.2.3',
            updated: () => false,
            ...fields,
        },
    };
}
