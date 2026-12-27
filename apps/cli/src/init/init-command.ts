import { basename, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { fileExists, repoFile, writeRepoTree } from '@mandor/store-fs';

import type { CliIo } from '../cli/cli-io.js';
import { EXIT_CODE } from '../cli/exit-code.js';
import { UsageError } from '../cli/usage-error.js';
import { usageOf } from '../cli/usage-of.js';
import { APP_LABELS, type AppName } from '../repos/app-names.js';
import { INIT_USAGE } from './init-usage.js';

const OPTIONS = {
    app: { type: 'string' },
    name: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
} as const;

const APPS = new Map<string | undefined, AppName>([
    ['request', 'request'],
    ['realtime', 'realtime'],
]);

/** What `mandor init` was asked: the folder as written, the app it is for and its name. */
function asked(folders: readonly string[], values: { app?: string; name?: string }) {
    const app = APPS.get(values.app);
    const [folder = '.', ...more] = folders;
    const name = (values.name ?? basename(resolve(folder))).trim();

    if (app === undefined) {
        throw new UsageError('init needs --app request or --app realtime.');
    }

    if (more.length > 0) {
        throw new UsageError('init takes one folder.');
    }

    if (name === '') {
        throw new UsageError('--name takes a name that is not blank.');
    }

    return { app, folder, name };
}

/** Lays the repo out; a place that cannot take it is a command written wrong. */
async function laid(root: string, folder: string, name: string): Promise<void> {
    try {
        await writeRepoTree(root, name);
    } catch {
        throw new UsageError(`init cannot write a repo named "${name}" in "${folder}".`);
    }
}

/** What to do next with the repo, spelled with the folder as the person wrote it. */
function nextStep(folder: string, app: AppName): string {
    const input = JSON.stringify({ origin: folder, app, name: 'My API' });

    return `A repo of Mandor ${APP_LABELS[app]} is ready in "${folder}". A first workspace:
  mandor tool create_workspace '${input}' --repo "${folder}"
`;
}

/**
 * `mandor init`: an empty repo in a folder, laid out as the app lays out an origin, for a project
 * that keeps its API beside its code. Nothing is committed, and a repo that is there is left alone.
 */
export async function initCommand(io: CliIo, args: readonly string[]): Promise<number> {
    const { values, positionals } = usageOf(() =>
        parseArgs({ args: [...args], options: OPTIONS, allowPositionals: true, strict: true }),
    );

    if (values.help === true) {
        io.out.write(INIT_USAGE);

        return EXIT_CODE.passed;
    }

    const { app, folder, name } = asked(positionals, values);
    const root = resolve(folder);

    if (await fileExists(repoFile(root))) {
        throw new Error(`"${folder}" already holds a repo of Mandor: nothing was written.`);
    }

    await laid(root, folder, name);
    io.out.write(nextStep(folder, app));

    return EXIT_CODE.passed;
}
