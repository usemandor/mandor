import type { Language } from '@mandor/i18n';
import type { ListedWorkspace } from '@mandor/ipc';
import type { WorkspaceOrder } from '@mandor/shell';

type Compare = (one: ListedWorkspace, other: ListedWorkspace) => number;

/** How each order compares two, given how two names compare in the language of the window. */
const ORDERS: Record<WorkspaceOrder, (byName: Compare) => Compare> = {
    recent: (byName) => (one, other) => changedAt(other) - changedAt(one) || byName(one, other),
    name: (byName) => byName,
};

/**
 * The moment and not its text: a date carries the time zone of whoever made the change, and two
 * of different zones do not sort as they are written. A workspace with none goes last.
 */
function changedAt({ modifiedAt }: ListedWorkspace): number {
    return modifiedAt === null ? 0 : Date.parse(modifiedAt);
}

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
