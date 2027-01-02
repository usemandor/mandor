import {
    type ChainLogger,
    type CollectionRunDeps,
    type CollectionRunEvent,
    memoryTokenStore,
    networkFor,
    redactedText,
} from '@mandor/runner';
import { DEFAULT_NETWORK_SETTINGS, type NetworkSettings } from '@mandor/schema';
import {
    assertUsableTls,
    cutResponseOf,
    headersOnWire,
    sendReasonOf,
    sendRequest,
    tlsOptionsOf,
    withCookieHeader,
} from '@mandor/transport-sync';

import type { CliIo, Output, Tone } from '../cli/cli-io.js';
import { assertResolvedHost, type HostHint } from './unresolved-host.js';
import { UnresolvedHostError } from './unresolved-host-error.js';

type Level = Parameters<ChainLogger['log']>[0];

const LEVELS: Record<Level, { tone: Tone; label: string }> = {
    error: { tone: 'red', label: 'error' },
    warn: { tone: 'yellow', label: 'warning' },
};

/**
 * The network of a terminal: the proxy its variables name, and the authorities of `--cacert`
 * beside the bundled ones. The settings of the app are not read: its proxy password is in its
 * keychain.
 */
function settingsOf(caPaths: readonly string[]): NetworkSettings {
    return {
        ...DEFAULT_NETWORK_SETTINGS,
        proxy: { ...DEFAULT_NETWORK_SETTINGS.proxy, mode: 'environment' },
        caPaths: [...caPaths],
    };
}

/** What a run hands the CLI as it goes, and what the CLI hands it before it starts. */
export type RunHooks = {
    onEvent: (event: CollectionRunEvent) => void;
    /** Called before a warning is written, so a line drawn in place steps aside for it. */
    interrupt: () => void;
    /** The authority files of `--cacert`, each one already read once. */
    caPaths: readonly string[];
    /** What is told of a url whose host no variable filled. */
    host: HostHint;
};

/** The transport of the CLI: a url whose host no variable filled is refused before it goes out. */
function transportOf(host: HostHint): CollectionRunDeps['transport'] {
    return {
        sendRequest: async (request, signal) => {
            assertResolvedHost(request.url, host);

            return sendRequest(request, signal);
        },
        withCookieHeader,
        headersOnWire,
        cutResponseOf,
        assertUsableTls,
        tlsOptionsOf,
        sendReasonOf: (error) =>
            error instanceof UnresolvedHostError ? 'invalid' : sendReasonOf(error),
    };
}

function told(err: Output, level: Level, message: string): void {
    const { tone, label } = LEVELS[level];

    err.write(`${err.paint(tone, label)}: ${redactedText(message)}\n`);
}

/**
 * What a run of the CLI is handed. Writing `mandor run` is the consent its scripts need, so no
 * approval is asked; tokens live in memory for the run, and nothing asks a person to sign in.
 */
export function runDeps(
    io: Pick<CliIo, 'err' | 'env' | 'startChain'>,
    { onEvent, interrupt, caPaths, host }: RunHooks,
): CollectionRunDeps {
    const settings = settingsOf(caPaths);
    // A script of a folder that fails runs before each of its requests: told once, it says all.
    const seen = new Set<string>();

    function note(level: Level, message: string): void {
        const key = `${level} ${message}`;

        if (seen.has(key)) {
            return;
        }

        seen.add(key);
        interrupt();
        told(io.err, level, message);
    }

    return {
        scripts: {
            approvals: { isApproved: () => Promise.resolve(true) },
            scriptsSwitch: { enabled: () => true },
            startChain: io.startChain,
        },
        logger: { log: note },
        networkFor: networkFor({
            settings: () => Promise.resolve(settings),
            resolveProxy: () => Promise.resolve('DIRECT'),
            env: io.env,
            proxyPassword: () => Promise.resolve(null),
            passphrase: () => Promise.resolve(null),
        }),
        transport: transportOf(host),
        oauth: { store: memoryTokenStore() },
        warn: (message) => {
            note('warn', message);
        },
        onEvent,
    };
}
