import { useId, type PropsWithChildren } from 'react';
import { Icon, type IconName } from '@mandor/icons';

import { EmptyArea } from './EmptyArea.js';

type EmptyStateProps = PropsWithChildren<{
    description: string;
    icon: IconName;
    title: string;
}>;

/**
 * A region with nothing in it, explained: what is missing, why, and the way out written under
 * the explanation, in `EmptyActions`. It says it the way the lines of a menu do, small and in one
 * column, because it is an indication and not a poster.
 *
 * The way out is written inside, and there is not always one: a kind of item this window never
 * registered has nothing to offer, and an empty state that demanded a button would be answered
 * with an empty one.
 *
 * The glyph is not optional. An empty region that says nothing about what belongs in it reads
 * as a region that failed to load, and the glyph is the first thing that tells the two apart.
 */
export function EmptyState({ children, description, icon, title }: EmptyStateProps) {
    const titleId = useId();

    return (
        <EmptyArea>
            <div
                aria-labelledby={titleId}
                className="flex min-w-0 items-start gap-gap-icon-text border-x border-transparent px-pad-control text-sm text-text-secondary"
                data-part="empty-state"
                role="status"
            >
                <span className="h-lh shrink-0 content-center" data-part="empty-state-glyph">
                    <Icon name={icon} size="sm" />
                </span>
                <div className="flex min-w-0 flex-col gap-gap-tight">
                    <h2 className="text-text-primary" id={titleId}>
                        {title}
                    </h2>
                    <div className="text-pretty">{description}</div>
                </div>
            </div>
            {children}
        </EmptyArea>
    );
}
