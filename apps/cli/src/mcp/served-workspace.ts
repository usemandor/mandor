import { loadRepo } from '@mandor/store-fs';

import { APP_LABELS, APP_OF_KIND, type AppName, KIND_OF_APP } from '../repos/app-names.js';
import type { KnownRepo } from '../repos/known-repos.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { type McpContext, servedRepos, servedWorkspaces } from './mcp-context.js';

function described({ workspace, repo }: FoundWorkspace): string {
    return `${workspace.id} (${workspace.name}, ${APP_LABELS[APP_OF_KIND[workspace.kind]]}, origin ${repo.origin})`;
}

/**
 * The workspace a tool works in, by the name the app shows or by its id. A write never guesses
 * between two: each is told with the id that names it alone.
 */
export function servedWorkspace(found: readonly FoundWorkspace[], written: string): FoundWorkspace {
    const named = found.filter(
        ({ workspace }) => workspace.name === written || workspace.id === written,
    );
    const [only] = named;

    if (only === undefined) {
        throw new Error(
            `No workspace is named "${written}". list_workspaces tells the ones there are.`,
        );
    }

    if (named.length > 1) {
        throw new Error(
            `"${written}" names ${String(named.length)} workspaces. Pass the id of one: ${named.map(described).join('; ')}.`,
        );
    }

    return only;
}

/** The workspace a tool names, among those the server serves now. */
export async function findWorkspace(context: McpContext, written: string): Promise<FoundWorkspace> {
    return servedWorkspace(await servedWorkspaces(context), written);
}

/** The name a folder handed with `--repo` carries in its `mandor.yaml`, as `mandor init` writes it. */
export async function folderName({ origin, root }: KnownRepo): Promise<string> {
    return (await loadRepo(root)).repo?.name ?? origin;
}

/** The repos a name reaches: by their origin, and a folder handed by the name it carries too. */
async function reposNamed(repos: readonly KnownRepo[], written: string): Promise<KnownRepo[]> {
    const exact = repos.filter(({ origin }) => origin === written);

    if (exact.length > 0) {
        return exact;
    }

    const folders = repos.filter(({ commits }) => !commits);
    const names = await Promise.all(folders.map(folderName));

    return folders.filter((_, at) => names[at] === written);
}

/** The origin of one app by its name: the two apps keep theirs apart, in folders of their own. */
export async function originRepo(
    context: McpContext,
    origin: string,
    app: AppName,
): Promise<KnownRepo> {
    const repos = await servedRepos(context, [app]);
    const [repo, another] = await reposNamed(repos, origin);

    if (another !== undefined) {
        const folders = `${String(repo?.origin)}, ${another.origin}`;

        throw new Error(`"${origin}" names several folders: ${folders}. Pass one of them.`);
    }

    if (repo === undefined) {
        const names = repos.map((served) => served.origin).join(', ');

        throw new Error(
            `No origin of Mandor ${APP_LABELS[app]} is named "${origin}". The ones here: ${names}.`,
        );
    }

    const { workspaces } = await loadRepo(repo.root);

    if (workspaces.some(({ kind }) => kind !== KIND_OF_APP[app])) {
        throw new Error(
            `"${origin}" holds workspaces of the other app: each app keeps origins of its own.`,
        );
    }

    return repo;
}
