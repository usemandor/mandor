import type { useMessages } from '@mandor/i18n';
import type { ChangesPending } from '@mandor/ipc';
import type { Origin } from '@mandor/schema';

export type OriginAction = 'empty' | 'remove';

type Messages = ReturnType<typeof useMessages>;

type Asked = {
    origin: Origin;
    stake: ChangesPending;
};

/**
 * The sentences of emptying, by who loses with it. One workspace alone is its own sentence: a
 * plural form also covers 21 in some languages.
 */
const EMPTYING = {
    local: { one: 'emptyOneBody', many: 'emptyBody' },
    shared: { one: 'emptySharedOneBody', many: 'emptySharedBody' },
} as const;

type Emptying = (typeof EMPTYING)[keyof typeof EMPTYING];

function countedBody(messages: Messages, words: Emptying, count: number): string {
    if (count === 1) {
        return messages(words.one);
    }

    return messages(words.many, { count });
}

/** What emptying says it takes: the workspaces it counts, and from whom. */
function emptyBody(messages: Messages, { origin, stake }: Asked): string {
    const count = stake.workspaces;

    if (count === 0) {
        return messages('emptyAllBody');
    }

    return countedBody(messages, EMPTYING[origin.url === undefined ? 'local' : 'shared'], count);
}

/** What removing says it takes: the copy, and the changes that exist nowhere else. */
function removeBody(messages: Messages, { stake }: Asked): string {
    const count = stake.pending ?? 0;

    if (count === 0) {
        return messages('removeBody');
    }

    return messages('removeLostBody', { count });
}

export const ORIGIN_BODY: Readonly<
    Record<OriginAction, (messages: Messages, asked: Asked) => string>
> = { empty: emptyBody, remove: removeBody };

/** Only what cannot be taken back asks for the name typed by hand. */
export const ASKS_NAME: Readonly<Record<OriginAction, boolean>> = { empty: false, remove: true };
