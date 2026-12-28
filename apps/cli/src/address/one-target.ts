import { UsageError } from '../cli/usage-error.js';
import { APP_LABELS, APP_OF_KIND } from '../repos/app-names.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import type { AddressTarget } from './address-targets.js';

/** The one place an address reaches: a node of a workspace, or the workspace itself (null). */
export type OneTarget = { found: FoundWorkspace; path: string | null };

/** A place as an address by names said it, to copy, when it came of one. */
type Candidate = OneTarget & { written?: string | undefined };

function candidateLine({ found, path, written }: Candidate): string {
    const { workspace, repo } = found;
    const id = path === null ? workspace.id : `${workspace.id}/${path}`;
    const address = written === undefined ? '' : `"${written}"  `;

    return `  ${address}--id ${id}  (${APP_LABELS[APP_OF_KIND[workspace.kind]]} · ${repo.origin})`;
}

/**
 * The place an address reaches, when it reaches exactly one. Two places are never guessed
 * between: each is told with the id that names it alone.
 */
export function oneTarget(targets: readonly AddressTarget[], text: string): OneTarget {
    const candidates = targets.flatMap(({ found, places }) =>
        places.map(({ path, written }) => ({ found, path, written })),
    );
    const [only] = candidates;

    if (only === undefined) {
        throw new UsageError(`Nothing matches "${text}". Run "mandor ls" to see what there is.`);
    }

    if (candidates.length > 1) {
        throw new UsageError(
            `"${text}" matches ${String(candidates.length)} places. Name one by its id, with ` +
                `--origin too when two share it:\n${candidates.map(candidateLine).join('\n')}`,
        );
    }

    return { found: only.found, path: only.path };
}
