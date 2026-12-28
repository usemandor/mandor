import { UsageError } from '../cli/usage-error.js';
import { APP_LABELS, APP_OF_KIND } from '../repos/app-names.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';

function candidateLine({ workspace, repo }: FoundWorkspace): string {
    return `  --workspace ${workspace.id}  (${workspace.name} · ${APP_LABELS[APP_OF_KIND[workspace.kind]]} · ${repo.origin})`;
}

/**
 * The workspace an import lands in, by the name the app shows or by its id. An import writes, so
 * two workspaces are never guessed between: each is told with the id that names it alone.
 */
export function importWorkspace(
    found: readonly FoundWorkspace[],
    written: string | null,
): FoundWorkspace {
    const named = found.filter(
        ({ workspace }) => workspace.name === written || workspace.id === written,
    );
    const [only] = named;

    if (written === null) {
        throw new UsageError('Name the workspace to import into with --workspace <name>.');
    }

    if (only === undefined) {
        throw new UsageError(
            `No workspace is named "${written}". Run "mandor ls" to see what there is.`,
        );
    }

    if (named.length > 1) {
        throw new UsageError(
            `"${written}" names ${String(named.length)} workspaces. Name one by its id, with ` +
                `the origin too when two share it (--origin, or origin from an agent):\n${named.map(candidateLine).join('\n')}`,
        );
    }

    return only;
}
