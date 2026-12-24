import type { Language } from '@mandor/i18n';
import type { ListedWorkspace } from '@mandor/ipc';
import type { WorkspaceOrder } from '@mandor/shell';

type Compare = (one: ListedWorkspace, other: ListedWorkspace) => number;

/** How each order compares two, given how two names compare in the language of the window. */
const ORDERS: Record<WorkspaceOrder, (byName: Compare) => Compare> = {
    // A date is written so that it sorts as text, and a workspace with none goes last.
    recent: (byName) => (one, other) =>
        (other.modifiedAt ?? '').localeCompare(one.modifiedAt ?? '') || byName(one, other),
    name: (byName) => byName,
};

export function sortWorkspaces(
    workspaces: readonly ListedWorkspace[],
    order: WorkspaceOrder,
    language: Language,
): ListedWorkspace[] {
    const collator = new Intl.Collator(language);

    return workspaces.toSorted(
        ORDERS[order]((one, other) => collator.compare(one.name, other.name)),
    );
}
