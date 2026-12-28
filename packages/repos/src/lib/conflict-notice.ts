import type { ConflictSummary } from '@mandor/ipc';
import { openConflicts } from '@mandor/shell';
import type { ToastRequest } from '@mandor/ui';

type NoticeWords = {
    resolve: string;
    named: (name: string) => string;
    unnamed: string;
    many: (count: number) => string;
};

type NoticeFacts = {
    originId: string | null;
    /** The files that wait, as main lists them now. */
    waiting: readonly ConflictSummary[];
    /** The name the push carried, for when the list has nothing yet. */
    name: string;
};

/**
 * The one notice an origin has for what clashed in it: with one file it says which, with several
 * how many, and it takes the place of the one before.
 */
export function conflictNotice(
    { originId, waiting, name }: NoticeFacts,
    words: NoticeWords,
): ToastRequest {
    const [only, ...rest] = waiting;
    const single = only?.name ?? name;
    const title = single === '' ? words.unnamed : words.named(single);

    return {
        action: {
            label: words.resolve,
            onSelect: () => {
                openConflicts(rest.length === 0 ? only?.id : undefined);
            },
        },
        key: `conflicts:${originId ?? ''}`,
        replaces: true,
        title: rest.length === 0 ? title : words.many(waiting.length),
        tone: 'warning',
    };
}
