import type { CollectionNode } from '@mandor/schema';
import { readCollectionTree } from '@mandor/store-fs';

import type { CliIo } from '../cli/cli-io.js';
import { EXIT_CODE } from '../cli/exit-code.js';
import { IMPORT_USAGE } from '../cli/usage.js';
import { APP_LABELS, APP_OF_KIND } from '../repos/app-names.js';
import { knownRepos } from '../repos/known-repos.js';
import { type FoundWorkspace, repoWorkspaces } from '../repos/repo-workspaces.js';
import { APP_IMPORTS } from './app-imports.js';
import { withConvertedScripts } from './converted-scripts.js';
import { importDocument } from './import-document.js';
import { importOptions, type ImportOptions } from './import-options.js';
import { importReport, type ImportReport } from './import-report.js';
import { importText } from './import-text.js';
import { importWorkspace } from './import-workspace.js';
import { newWorkspaceTarget } from './new-workspace-target.js';
import { writeImport } from './write-import.js';

/** The workspace that is there, with the document read as its app reads one for a collection. */
async function standingTarget(io: CliIo, options: ImportOptions) {
    const repos = await knownRepos({
        appData: io.appData,
        apps: ['request', 'realtime'],
        repos: options.repos,
        origin: options.origin,
    });
    const found = importWorkspace(await repoWorkspaces(repos, io.err), options.workspace);
    const app = APP_OF_KIND[found.workspace.kind];
    const keeps = APP_IMPORTS[app];
    const { format, read } = await importDocument(
        options.paths,
        keeps.formats,
        `Mandor ${APP_LABELS[app]}`,
        io.signal,
    );

    return { found, keeps, format: format.label, read };
}

function marksIn(nodes: readonly CollectionNode[]): [string, string][] {
    return nodes.flatMap((node) => {
        if (node.kind !== 'item') {
            return marksIn(node.children);
        }

        return node.mark === undefined ? [] : [[node.path, node.mark]];
    });
}

/** The method of every request that stands, by its path: what names one the document drops. */
async function standingMarks({ repo, workspace }: FoundWorkspace) {
    const { nodes } = await readCollectionTree(repo.root, workspace.id);

    return new Map(marksIn(nodes));
}

/**
 * Finds the workspace, or makes the one asked for, reads the document as its app would, writes the
 * plan and saves it: what `mandor import` prints and the tool of the MCP answers.
 */
export async function importReportOf(io: CliIo, options: ImportOptions): Promise<ImportReport> {
    const creates = options.newWorkspace !== null;
    const target = creates ? newWorkspaceTarget : standingTarget;
    const { found, keeps, format, read } = await target(io, options);
    const converted = options.convertScripts;
    const resources = converted
        ? await withConvertedScripts(found, read.resources)
        : read.resources;
    const brought = { ...read, resources };
    const marks = await standingMarks(found);
    const done = await writeImport({ io, found, read: brought, keeps, options, creates });

    return importReport({ ...done, found, document: done.name, format, converted, marks });
}

/**
 * `mandor import`: a document into a workspace that is there, the way the window imports a
 * collection, for a CI that keeps one up to date from its spec; or into one it makes. Exits 1 when an entry let in
 * could not be written; what stayed out on purpose is told, and is no failure.
 */
export async function importCommand(io: CliIo, args: readonly string[]): Promise<number> {
    const options = importOptions(args);

    if (options.help) {
        io.out.write(IMPORT_USAGE);

        return EXIT_CODE.passed;
    }

    const report = await importReportOf(io, options);
    const failed = report.entries.some((entry) => entry.outcome === 'failed');

    io.out.write(
        options.json ? `${JSON.stringify(report, null, 2)}\n` : importText(report, io.out),
    );

    return failed ? EXIT_CODE.failed : EXIT_CODE.passed;
}
