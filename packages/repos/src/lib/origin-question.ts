import type { useMessages } from '@mandor/i18n';
import type { ChangesPending } from '@mandor/ipc';
import type { Origin } from '@mandor/schema';

export type OriginAction = 'empty' | 'remove';

type Messages = ReturnType<typeof useMessages>;

type Asked = {
    origin: Origin;
    stake: ChangesPending;
};

/** What emptying says it takes: the workspaces it counts, and from whom. */
function emptyBody(messages: Messages, { origin, stake }: Asked): string {
    const count = stake.workspaces;

    if (count === 0) {
        return messages('emptyAllBody');
    }

    if (origin.url === undefined) {
        return messages('emptyBody', { count });
    }

    return messages('emptySharedBody', { count });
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
