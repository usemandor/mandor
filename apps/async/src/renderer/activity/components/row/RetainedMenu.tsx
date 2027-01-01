import { useMessages } from '@mandor/i18n';
import { fireAndForget } from '@mandor/shell';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from '@mandor/ui';
import { use, type PropsWithChildren } from 'react';

import type { ConnectionMessage } from '../../activity-entry.js';
import { TimelineConnectionContext } from '../../connection-of-timeline.js';
import { clearRetained } from '../../lib/clear-retained.js';

type RetainedMenuProps = PropsWithChildren<{ record: ConnectionMessage }>;

/** The menu of a retained message that arrived: asking the broker to stop keeping it. */
export function RetainedMenu({ children, record }: RetainedMenuProps) {
    const messages = useMessages('connections');
    const connectionId = use(TimelineConnectionContext);
    const { direction, event, retain } = record;

    if (retain !== true || direction !== 'in' || event === undefined) {
        return children;
    }

    if (connectionId === undefined) {
        return children;
    }

    return (
        <ContextMenu>
            <ContextMenuTrigger>
                <div className="contents" data-part="retained-menu">
                    {children}
                </div>
            </ContextMenuTrigger>
            <ContextMenuContent>
                <ContextMenuItem
                    onSelect={() => {
                        fireAndForget(clearRetained(connectionId, event));
                    }}
                >
                    {messages('clearRetained')}
                </ContextMenuItem>
            </ContextMenuContent>
        </ContextMenu>
    );
}
