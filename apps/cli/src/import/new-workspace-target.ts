import { batchName, type InteropFile, type InteropRead } from '@mandor/interop-core';
import { newId, workspaceSchema } from '@mandor/schema';
import { freeWorkspaceName, loadRepo } from '@mandor/store-fs';

import type { CliIo } from '../cli/cli-io.js';
import { UsageError } from '../cli/usage-error.js';
import { validated } from '../mcp/validated.js';
import { APP_LABELS, APP_OF_KIND, type AppName, KIND_OF_APP } from '../repos/app-names.js';
import { knownRepos, type KnownRepo } from '../repos/known-repos.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { APP_IMPORTS, type AppImport } from './app-imports.js';
import { formatOf, givenFiles, readDocument } from './import-document.js';
import type { ImportOptions } from './import-options.js';

const APPS: readonly AppName[] = ['request', 'realtime'];

/** The app a document makes a workspace of, and the origin it makes it in. */
type Home = { app: AppName; repo: KnownRepo };

/** A workspace to be made, with the document that fills it already read. */
export type NewWorkspaceTarget = {
    found: FoundWorkspace;
    keeps: AppImport;
    format: string;
    read: InteropRead;
};

/**
 * The repos of one app a new workspace could go into: its origins on this machine, or the folders
 * handed that hold no workspace of the other app.
 */
async function reposOf(io: CliIo, options: ImportOptions, app: AppName): Promise<KnownRepo[]> {
    const { repos: folders, origin } = options;
    const apps = folders.length > 0 ? APPS : [app];
    const repos = await knownRepos({ appData: io.appData, apps, repos: folders, origin: null });
    const fits = await Promise.all(
        repos.map(async (repo) => {
            const { workspaces } = await loadRepo(repo.root);

            return workspaces.every(({ kind }) => APP_OF_KIND[kind] === app);
        }),
    );

    return repos.filter(
        (repo, index) => fits[index] === true && (origin === null || repo.origin === origin),
    );
}

/**
 * The first app that reads the document and has an origin for it, Request first. Two origins are
 * never guessed between.
 */
async function homeOf(
    io: CliIo,
    options: ImportOptions,
    files: readonly InteropFile[],
): Promise<Home> {
    const { repos, origin } = options;

    // Answers for a name no app knows, or a machine with no origin, before anything else.
    await knownRepos({ appData: io.appData, apps: APPS, repos, origin });

    const every = APPS.flatMap((app) => [...APP_IMPORTS[app].formats]);
    const { label } = formatOf(files, { formats: every, app: 'Mandor', scope: 'workspace' });

    for (const app of APPS) {
        const reads = APP_IMPORTS[app].formats.some((format) => format.sniff(files));
        const [repo, ...more] = reads ? await reposOf(io, options, app) : [];

        if (more.length > 0) {
            const names = [repo, ...more].map((each) => each?.origin).join(', ');

            throw new UsageError(
                `More than one origin takes it: ${names}. Name one (--origin, or origin from an agent), or one --repo.`,
            );
        }

        if (repo !== undefined) {
            return { app, repo };
        }
    }

    throw new UsageError(
        `No origin here takes this ${label} document: the ones at hand hold workspaces of the other app.`,
    );
}

/**
 * The workspace `--new-workspace` asks for: in the app that reads the document, under the name
 * given or the document's, never one that is taken.
 */
export async function newWorkspaceTarget(
    io: CliIo,
    options: ImportOptions,
): Promise<NewWorkspaceTarget> {
    const files = await givenFiles(options.paths, io.signal);
    const { app, repo } = await homeOf(io, options, files);
    const keeps = APP_IMPORTS[app];
    const { format, read } = await readDocument(files, {
        formats: keeps.formats,
        app: `Mandor ${APP_LABELS[app]}`,
        scope: 'workspace',
    });
    const { workspaces } = await loadRepo(repo.root);
    const wanted = options.newWorkspace ?? '';
    const name = freeWorkspaceName(
        workspaces.map((each) => each.name),
        wanted === '' ? batchName(files, read.name) : wanted,
    );
    const workspace = validated(
        workspaceSchema,
        { id: newId(), name, kind: KIND_OF_APP[app] },
        'workspace',
    );

    return { found: { workspace, repo }, keeps, format: format.label, read };
}
