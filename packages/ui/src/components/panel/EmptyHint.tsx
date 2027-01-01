import { Icon, type IconName } from '@mandor/icons';
import type { PropsWithChildren } from 'react';

import { EmptyKeys } from './EmptyKeys.js';

type EmptyHintProps = PropsWithChildren<{
    icon: IconName;
    /** The keys that do what the line says, written as the platform writes them. */
    shortcut?: string | undefined;
}>;

/**
 * One thing an empty region tells and does not do itself: a step, or keys that work from here.
 * It sits on the same columns as an `EmptyAction`, and nothing answers under the pointer.
 */
export function EmptyHint({ children, icon, shortcut }: EmptyHintProps) {
    return (
        <p
            className="flex h-control min-w-0 items-center gap-gap-icon-text border border-transparent px-pad-control text-sm text-text-secondary"
            data-part="empty-hint"
        >
            <Icon name={icon} size="sm" />
            <span className="min-w-0 truncate">{children}</span>
            <EmptyKeys shortcut={shortcut} />
        </p>
    );
}
