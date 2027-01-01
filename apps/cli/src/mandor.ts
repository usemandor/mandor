import { homedir } from 'node:os';
import { addAbortSignal } from 'node:stream';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import { styleText } from 'node:util';
// eslint-disable-next-line no-restricted-imports -- plain Node starts a worker after it, Electron's main does not
import { setFlagsFromString } from 'node:v8';

import { newScriptSlots, redactedText, REGEX_FLAGS, startScriptWorker } from '@mandor/runner';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';

import manifest from '../package.json' with { type: 'json' };
import type { Output } from './cli/cli-io.js';
import { EXIT_CODE } from './cli/exit-code.js';
import { isLiveStream } from './cli/live-stream.js';
import { programWatch } from './cli/program-changed.js';
import { programVersion } from './cli/program-version.js';
import { runMandor } from './cli/run-mandor.js';
import { terminalText } from './cli/terminal-text.js';
import { appDataDir } from './repos/app-data-dir.js';

/** When the build made this file; absent where the sources run as they are. */
declare const __MANDOR_BUILT_AT__: string | undefined;

/** What a line holds when the stream does not say: a pipe has no width. */
const COLUMNS = 80;

/** Back to the start of the line, and the line erased. */
const ERASE = '\r\u001B[2K';

/**
 * Plain where the stream is no terminal or `NO_COLOR` is set: Node decides, per stream. Every
 * text loses its control characters but its colors, then is redacted, on its way out: the last
 * hand before a log others read, though the reports already redact before they cut or escape. A
 * secret split by a control character is joined again before it is looked for.
 */
function outputOf(stream: NodeJS.WriteStream): Output {
    return {
        write: (text) => {
            stream.write(redactedText(terminalText(text)));
        },
        erase: () => {
            stream.write(ERASE);
        },
        paint: (tone, text) => styleText(tone, text, { stream }),
        live: isLiveStream(stream, process.env),
        // Typed as always there, `columns` is only set on a terminal.
        columns: () => (stream.isTTY ? stream.columns : COLUMNS),
    };
}

/**
 * A reader that leaves early, as `mandor ls | head -1` does, closes the pipe under the stream:
 * what is left to say has nobody to read it, and the command goes on to its exit code. Any other
 * failure of a stream still stops the program.
 */
function ignoreClosedPipe(error: NodeJS.ErrnoException): void {
    if (error.code !== 'EPIPE') {
        throw error;
    }
}

/** Waits for what a stream holds: a pipe on Windows writes later, and an exit would cut it. */
function drained(stream: NodeJS.WriteStream): Promise<void> {
    return new Promise((resolve) => {
        stream.write('', () => {
            resolve();
        });
    });
}

/** All of stdin; a run cut while it waits for more ends as cut. */
async function stdinText(signal: AbortSignal): Promise<string> {
    try {
        return await text(addAbortSignal(signal, process.stdin));
    } catch (error) {
        signal.throwIfAborted();

        throw error;
    }
}

/**
 * The program: the only place that touches the process. The first Ctrl+C, the SIGTERM of a
 * cancelled CI job or a stopped container, or the SIGHUP of a closed terminal, cuts the run, which still tells what it ran; a second
 * one leaves at once. It exits when it is done: a socket a server keeps alive must not hold a CI
 * job open.
 */
async function main(): Promise<void> {
    const controller = new AbortController();
    // Built, the worker is the file beside this one; no worker starts until a script runs.
    const slots = newScriptSlots(fileURLToPath(new URL('script-worker.mjs', import.meta.url)));

    // Asked for before anything runs: it remembers the file as it was when the program started.
    const updated = programWatch(fileURLToPath(import.meta.url));

    // What a library uses that Node will retire is ours to follow: whoever runs this cannot fix it.
    process.noDeprecation = true;

    // Before any schema is read: a regex compiled earlier would not have the linear engine.
    setFlagsFromString(REGEX_FLAGS);

    function interrupt(): void {
        if (controller.signal.aborted) {
            process.exit(EXIT_CODE.cancelled);
        }

        controller.abort();
    }

    process.on('SIGINT', interrupt);
    process.on('SIGTERM', interrupt);
    process.on('SIGHUP', interrupt);
    process.stdout.on('error', ignoreClosedPipe);
    process.stderr.on('error', ignoreClosedPipe);

    const code = await runMandor({
        argv: process.argv.slice(2),
        env: process.env,
        out: outputOf(process.stdout),
        err: outputOf(process.stderr),
        signal: controller.signal,
        appData: appDataDir({ platform: process.platform, env: process.env, home: homedir() }),
        startChain: (options) => startScriptWorker(slots, options),
        stdin: () => stdinText(controller.signal),
        stdinStream: () => process.stdin,
        mcpWire: () => new StdioServerTransport(),
        version: programVersion(
            manifest.version,
            typeof __MANDOR_BUILT_AT__ === 'string' ? __MANDOR_BUILT_AT__ : undefined,
        ),
        updated,
    });

    process.off('SIGINT', interrupt);
    process.off('SIGTERM', interrupt);
    process.off('SIGHUP', interrupt);
    slots.close();
    await Promise.all([drained(process.stdout), drained(process.stderr)]);
    process.exit(code);
}

await main();
