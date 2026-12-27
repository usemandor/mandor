import type { Readable } from 'node:stream';

import type { ScriptChain, ScriptChainOptions } from '@mandor/runner';
import type { Transport } from '@modelcontextprotocol/server';

/** The tones the CLI writes in. */
export type Tone = 'green' | 'red' | 'yellow' | 'cyan' | 'dim' | 'bold';

/** One stream the CLI writes to, and how it colors: plain when it is no terminal or `NO_COLOR` is set. */
export type Output = {
    write: (text: string) => void;
    paint: (tone: Tone, text: string) => string;
    /** A terminal a person watches: one line may be drawn and redrawn in place. */
    live: boolean;
    /** How many characters a line holds before it wraps: a line drawn in place is cut to it. */
    columns: () => number;
    /** Erases the line the cursor is on and goes back to its start: how a live line redraws. */
    erase: () => void;
};

/**
 * Everything the CLI takes from its process, handed in: a test runs the whole program with no
 * process of its own, and only `mandor.ts` touches the real one.
 */
export type CliIo = {
    argv: readonly string[];
    env: Readonly<Record<string, string | undefined>>;
    out: Output;
    err: Output;
    /** Cut by the first Ctrl+C: the request in flight ends and the run tells what it ran. */
    signal: AbortSignal;
    /** The folder Electron calls `appData` on this machine, where each app keeps its data. */
    appData: string;
    /** Where the scripts of a run go: the worker beside the program, or the engine of a test. */
    startChain: (options: ScriptChainOptions) => ScriptChain;
    /** All that stdin holds, read to its end; only a command told to read it asks. */
    stdin: () => Promise<string>;
    /** Stdin as it comes, for a command that answers it line by line. */
    stdinStream: () => Readable;
    /** Where `mandor mcp` talks to its agent: the stdio of the process, or one end of a pair in a test. */
    mcpWire: () => Transport;
    version: string;
    /** Whether the program on disk is no longer the one running: it was installed again. */
    updated: () => boolean;
};
