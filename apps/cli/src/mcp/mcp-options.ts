import { parseArgs } from 'node:util';

import { listOf, textOf } from '../cli/option-value.js';
import { usageOf } from '../cli/usage-of.js';
import { UsageError } from '../cli/usage-error.js';
import type { AppName } from '../repos/app-names.js';

/** The flags that say what a server of tools reaches and may do, whoever starts it. */
export const SERVER_OPTIONS = {
    repo: { type: 'string', multiple: true },
    origin: { type: 'string' },
    'allow-execute': { type: 'boolean' },
    'allow-secrets-env': { type: 'boolean' },
    'allow-scripts': { type: 'boolean' },
    permission: { type: 'string', multiple: true },
    app: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
} as const;

/** What the person let the agent do beyond reading and writing files; each is off unless written. */
export type McpAllow = {
    /** Sends requests and runs collections: the tools that reach the network exist. */
    execute: boolean;
    /** Takes the values of `MANDOR_VAR_*` from the process, secrets included, when it sends. */
    secretsEnv: boolean;
    /** Runs the scripts of what it sends; without it they are skipped and told. */
    scripts: boolean;
};

/** What `mandor mcp` was started with: which repos it serves, and what the agent may do. */
export type McpOptions = {
    repos: string[];
    origin: string | null;
    app: AppName | null;
    allow: McpAllow;
    help: boolean;
};

/**
 * What each value of `--permission` allows, from the least. It is the one value a plugin can hand
 * over, where a choice adds or takes away no flag.
 */
const PERMISSIONS = {
    write: { execute: false, secretsEnv: false, scripts: false },
    send: { execute: true, secretsEnv: false, scripts: false },
    test: { execute: true, secretsEnv: false, scripts: true },
    'test-secrets': { execute: true, secretsEnv: true, scripts: true },
} as const satisfies Record<string, McpAllow>;

function isPermission(value: string): value is keyof typeof PERMISSIONS {
    return Object.hasOwn(PERMISSIONS, value);
}

/**
 * What the flags allow. Secrets and scripts only matter to what sends: written without
 * `--allow-execute` they would open nothing, and a person who wrote them believes they did.
 */
function flagsAllow({ execute, secretsEnv, scripts }: McpAllow): McpAllow {
    if (!execute && (secretsEnv || scripts)) {
        throw new UsageError(
            '--allow-secrets-env and --allow-scripts only apply when sending: add --allow-execute.',
        );
    }

    return { execute, secretsEnv, scripts };
}

/** What `--permission` says, written once and alone: it is never added to what a flag opens. */
function permissionAllow([level = '', ...more]: readonly string[], flags: McpAllow): McpAllow {
    if (more.length > 0) {
        throw new UsageError('--permission is written once.');
    }

    if (Object.values(flags).includes(true)) {
        throw new UsageError(
            '--permission says all that is allowed: write it alone, without --allow-execute, --allow-secrets-env or --allow-scripts.',
        );
    }

    if (!isPermission(level)) {
        throw new UsageError(
            `--permission takes write, send, test or test-secrets, not "${level}".`,
        );
    }

    return { ...PERMISSIONS[level] };
}

/** What `parseArgs` reads of `SERVER_OPTIONS`. */
type ServerValues = ReturnType<typeof parseArgs<{ options: typeof SERVER_OPTIONS }>>['values'];

function allowOf(values: ServerValues): McpAllow {
    const flags = {
        execute: values['allow-execute'] === true,
        secretsEnv: values['allow-secrets-env'] === true,
        scripts: values['allow-scripts'] === true,
    };

    return values.permission === undefined
        ? flagsAllow(flags)
        : permissionAllow(values.permission, flags);
}

function appOf(written: string | null): AppName | null {
    if (written === null || written === 'request' || written === 'realtime') {
        return written;
    }

    throw new UsageError(`--app takes request or realtime, not "${written}".`);
}

/** What the flags of a server ask for, as written. */
export function serverAskOf(values: ServerValues): McpOptions {
    return {
        repos: listOf(values.repo),
        origin: textOf(values.origin),
        app: appOf(textOf(values.app)),
        allow: allowOf(values),
        help: values.help === true,
    };
}

/** Reads the arguments of `mandor mcp`; anything node does not take is a command written wrong. */
export function mcpOptions(args: readonly string[]): McpOptions {
    const { values } = usageOf(() =>
        parseArgs({
            args: [...args],
            options: SERVER_OPTIONS,
            allowPositionals: false,
            strict: true,
        }),
    );

    return serverAskOf(values);
}
