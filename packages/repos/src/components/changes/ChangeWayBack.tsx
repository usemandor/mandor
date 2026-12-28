import { useMessages } from '@mandor/i18n';
import { CheckIcon, DiscardIcon } from '@mandor/icons';
import { Button } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import type { Way } from '../../lib/change-way.js';

const DONE = { restore: 'restored', revert: 'reverted' } as const satisfies Record<Way, string>;

type ChangeWayBackProps = PropsWithChildren<{ way: Way; taken: boolean; onPress: () => void }>;

/** The way back from a change or from one of its files, or the mark that it was taken. */
export function ChangeWayBack({ children, way, taken, onPress }: ChangeWayBackProps) {
    const messages = useMessages('changes');

    if (taken) {
        return (
            <span
                className="flex shrink-0 items-center gap-gap-icon-text text-sm text-text-secondary"
                data-part="change-way-back"
            >
                <CheckIcon size="sm" />
                {messages(DONE[way])}
            </span>
        );
    }

    return (
        <Button onClick={onPress}>
            <DiscardIcon size="sm" />
            {children}
        </Button>
    );
}
