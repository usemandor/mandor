import { useMessages } from '@mandor/i18n';
import type { Result, UndoAnswer, UndoBlock } from '@mandor/ipc';
import { useToast } from '@mandor/ui';
import { useCallback } from 'react';

import { fireAndForget } from '../fire-and-forget.js';
import { useFailureToast } from './useFailureToast.js';

/** One way back: how it is asked for, and what hears whether it came. */
export type WayBack = {
    /** `rename` brings under a free name what would share one with something of today. */
    ask: (rename: boolean) => Promise<Result<UndoAnswer>>;
    /** Told once per try: whether anything came back. */
    onSettled?: ((back: boolean) => void) | undefined;
};

/** The words of each reason something could not come back. */
const BLOCK_WORDS = {
    occupied: 'restoreOccupied',
    'changed-since': 'restoreChangedSince',
    conflict: 'restoreConflict',
    'in-conflict': 'restoreInConflict',
    'name-taken': 'restoreNameTaken',
    unreadable: 'restoreUnreadable',
} as const satisfies Record<UndoBlock['reason'], string>;

/**
 * Asks for something back and says whatever kept it, or part of it, from coming. A name somebody
 * else has now offers to come back under another one.
 */
export function useGoBack(): (way: WayBack) => void {
    const messages = useMessages('shell');
    const { notify } = useToast();
    const notifyFailure = useFailureToast();

    return useCallback(
        (way: WayBack): void => {
            async function goBack(rename: boolean): Promise<void> {
                const result = await way.ask(rename);

                way.onSettled?.(result.ok && result.value.status === 'done');

                if (!result.ok) {
                    notifyFailure(result.error.code);

                    return;
                }

                tell(result.value);
            }

            function tell(answer: UndoAnswer): void {
                if ('blocks' in answer) {
                    blocked(answer.blocks);

                    return;
                }

                if ('left' in answer) {
                    short(answer.left);

                    return;
                }

                notify({ title: messages('restoreNothing'), tone: 'info' });
            }

            /** What came back short of something, by name. */
            function short(left: readonly string[]): void {
                if (left.length === 0) {
                    return;
                }

                notify({
                    title: messages('restoreLeft', { count: left.length, names: left.join(', ') }),
                    detail: messages('restoreLeftDetail'),
                    tone: 'warning',
                });
            }

            function blocked(blocks: readonly UndoBlock[]): void {
                const renaming = blocks.every((block) => block.reason === 'name-taken');
                const action = {
                    label: messages('restoreRenamed'),
                    onSelect: () => {
                        fireAndForget(goBack(true));
                    },
                };

                notify({
                    title: messages('restoreBlocked'),
                    tone: 'warning',
                    detail: blocks
                        .map(({ reason, name }) => messages(BLOCK_WORDS[reason], { name }))
                        .join(' '),
                    ...(renaming ? { action } : {}),
                });
            }

            fireAndForget(goBack(false));
        },
        [messages, notify, notifyFailure],
    );
}
