import { parseArgs } from 'node:util';

import { addressTargets } from '../address/address-targets.js';
import { askedAddress } from '../address/asked-address.js';
import { oneTarget } from '../address/one-target.js';
import type { CliIo } from '../cli/cli-io.js';
import { CURL_USAGE } from '../cli/curl-usage.js';
import { EXIT_CODE } from '../cli/exit-code.js';
import { listOf, textOf } from '../cli/option-value.js';
import { terminalText } from '../cli/terminal-text.js';
import { usageOf } from '../cli/usage-of.js';
import { UsageError } from '../cli/usage-error.js';
import { knownRepos } from '../repos/known-repos.js';
import { repoWorkspaces } from '../repos/repo-workspaces.js';
import { itemCurl, leftOutNotes } from './item-curl.js';

const OPTIONS = {
    id: { type: 'string' },
    env: { type: 'string' },
    var: { type: 'string', multiple: true },
    repo: { type: 'string', multiple: true },
    origin: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
} as const;

function parsed(args: readonly string[]) {
    const { values, positionals } = usageOf(() =>
        parseArgs({ args: [...args], options: OPTIONS, allowPositionals: true, strict: true }),
    );
    const [address, extra] = positionals;

    if (extra !== undefined) {
        throw new UsageError(`Name one request: "${extra}" is one too many.`);
    }

    return { ...values, address: address ?? null };
}

/** The request the arguments point at: a workspace alone is none, nor is one of Realtime. */
async function targetOf(io: CliIo, options: ReturnType<typeof parsed>) {
    const address = askedAddress({ address: options.address, id: textOf(options.id) }, 'print');
    const known = await knownRepos({
        appData: io.appData,
        apps: ['request'],
        repos: listOf(options.repo),
        origin: textOf(options.origin),
    });
    const workspaces = await repoWorkspaces(known, io.err);
    const { found, path } = oneTarget(await addressTargets(workspaces, address), address.text);

    if (found.workspace.kind !== 'sync' || path === null) {
        throw new UsageError(`"${address.text}" is not a request of Mandor Request.`);
    }

    return { found, path };
}

/** `mandor curl`: prints a saved request as a curl command, sending nothing. */
export async function curlPrintCommand(io: CliIo, args: readonly string[]): Promise<number> {
    const options = parsed(args);

    if (options.help === true) {
        io.out.write(CURL_USAGE);

        return EXIT_CODE.passed;
    }

    const target = await targetOf(io, options);
    const environment = textOf(options.env);
    const printed = await itemCurl({ ...target, environment, vars: listOf(options.var) });

    io.out.write(`${terminalText(printed.curl)}\n`);

    for (const note of leftOutNotes(printed)) {
        io.err.write(`${io.err.paint('yellow', 'warning')}: ${terminalText(note)}\n`);
    }

    return EXIT_CODE.passed;
}
