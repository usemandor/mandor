import type { ChangeList, ChangesListRequest, Result } from '@mandor/ipc';

/** The most one read asks for. */
const MOST = 200;

type Ask = (limit: number, from?: ChangesListRequest['from']) => Promise<Result<ChangeList>>;

/** A page with the one that follows it joined on. */
export function joined(page: ChangeList, next: ChangeList): ChangeList {
    return { ...next, changes: [...page.changes, ...next.changes] };
}

/**
 * The history from its newest change until `wanted` rows are read or it ends, a page at a time.
 * Null when not even the first one could be read; a later failure keeps what had been.
 */
export async function readFromTop(
    ask: Ask,
    wanted: number,
    stillAsked: () => boolean,
): Promise<ChangeList | null> {
    const first = await ask(Math.min(MOST, wanted));

    if (!first.ok) {
        return null;
    }

    let page = first.value;

    while (page.next && page.changes.length < wanted && stillAsked()) {
        const result = await ask(Math.min(MOST, wanted - page.changes.length), page.next);

        if (!result.ok) {
            return page;
        }

        page = joined(page, result.value);
    }

    return page;
}
