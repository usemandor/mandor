import { parseArgs } from 'node:util';

import { listOf, textOf } from '../cli/option-value.js';
import { usageOf } from '../cli/usage-of.js';
import { UsageError } from '../cli/usage-error.js';

/** The flags that say what a server of tools reaches and may do, whoever starts it. */
export const SERVER_OPTIONS = {
    repo: { type: 'string', multiple: true },
    origin: { type: 'string' },
    'allow-execute': { type: 'boolean' },
    'allow-secrets-env': { type: 'boolean' },
    'allow-scripts': { type: 'boolean' },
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
    allow: McpAllow;
    help: boolean;
};

/**
 * What is allowed, as written. Secrets and scripts only matter to what sends: written without
 * `--allow-execute` they would open nothing, and a person who wrote them believes they did.
 */
function allowOf(execute: boolean, secretsEnv: boolean, scripts: boolean): McpAllow {
    if (!execute && (secretsEnv || scripts)) {
        throw new UsageError(
            '--allow-secrets-env and --allow-scripts only apply when sending: add --allow-execute.',
        );
    }

    return { execute, secretsEnv, scripts };
}

/** What `parseArgs` reads of `SERVER_OPTIONS`. */
type ServerValues = ReturnType<typeof parseArgs<{ options: typeof SERVER_OPTIONS }>>['values'];

/** What the flags of a server ask for, as written. */
export function serverAskOf(values: ServerValues): McpOptions {
    return {
        repos: listOf(values.repo),
        origin: textOf(values.origin),
        allow: allowOf(
            values['allow-execute'] === true,
            values['allow-secrets-env'] === true,
            values['allow-scripts'] === true,
        ),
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
