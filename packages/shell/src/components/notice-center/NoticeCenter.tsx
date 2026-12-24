import { useMessages } from '@mandor/i18n';
import {
    CornerCount,
    EmptyState,
    IconButton,
    Popover,
    PopoverPanel,
    PopoverTrigger,
} from '@mandor/ui';
import { useEffect, useState } from 'react';

import { useShellStore } from '../../hooks/useShellStore.js';
import { selectUnreadNotices, type Notice } from '../../notices.slice.js';
import { NOTICES_SURFACE } from '../../command/window-commands.js';
import { registerSurface } from '../../command/window-surface.js';
import { focusFirstRow } from './focus-first-row.js';
import { NoticeRow } from './NoticeRow.js';

/**
 * The bell of the status line and the list it opens: every warning and every error of the
 * session, kept after the toast that carried it was closed. Opening it reads everything in it.
 */
export function NoticeCenter() {
    const messages = useMessages('notices');
    const notices = useShellStore((state) => state.notices);
    const open = useShellStore((state) => state.noticesOpen);
    const unread = useShellStore(selectUnreadNotices);
    const setOpen = useShellStore((state) => state.setNoticesOpen);
    const markRead = useShellStore((state) => state.markNoticesRead);
    const dismiss = useShellStore((state) => state.dismissNotice);
    const clear = useShellStore((state) => state.clearNotices);

    useEffect(
        () =>
            registerSurface({
                id: NOTICES_SURFACE,
                open: (state) => {
                    state.setNoticesOpen(true);
                },
            }),
        [],
    );

    return (
        <Popover
            onOpenChange={(next) => {
                setOpen(next);
                markRead();
            }}
            open={open}
        >
            <CornerCount count={unread} tone="accent">
                <PopoverTrigger>
                    <IconButton
                        icon="bell"
                        iconSize="sm"
                        label={
                            unread === 0
                                ? messages('bell')
                                : messages('bellUnread', { count: unread })
                        }
                        size="xs"
                    />
                </PopoverTrigger>
            </CornerCount>
            <PopoverPanel label={messages('title')} shape="record">
                <NoticeList notices={notices} onClear={clear} onDismiss={dismiss} />
            </PopoverPanel>
        </Popover>
    );
}

type NoticeListProps = {
    notices: readonly Notice[];
    onClear: () => void;
    onDismiss: (id: string) => void;
};

function NoticeList({ notices, onClear, onDismiss }: NoticeListProps) {
    const messages = useMessages('notices');

    return (
        <section aria-label={messages('title')} className="flex flex-col">
            <div
                className="flex h-header items-center justify-between gap-gap-control border-x border-transparent ps-pad-panel pe-pad-control"
                data-part="notice-header"
            >
                <h2 className="text-sm font-semibold text-text-primary">{messages('title')}</h2>
                <ClearAll empty={notices.length === 0} onClear={onClear} />
            </div>
            <NoticeRows notices={notices} onDismiss={onDismiss} />
        </section>
    );
}

function ClearAll({ empty, onClear }: { empty: boolean; onClear: () => void }) {
    const messages = useMessages('notices');

    if (empty) {
        return null;
    }

    return <IconButton icon="clear-all" label={messages('clearAll')} onClick={onClear} />;
}

function NoticeRows({ notices, onDismiss }: Omit<NoticeListProps, 'onClear'>) {
    const messages = useMessages('notices');
    // The ages are told from the moment the list opened: the panel leaves when it closes, so the
    // next opening tells them again.
    const [now] = useState(Date.now);

    if (notices.length === 0) {
        return (
            <EmptyState
                description={messages('emptyDescription')}
                icon="bell"
                title={messages('emptyTitle')}
            />
        );
    }

    return (
        <ul className="flex max-h-96 list-none flex-col overflow-y-auto" ref={focusFirstRow}>
            {notices.map((notice) => (
                <NoticeRow key={notice.id} notice={notice} now={now} onDismiss={onDismiss} />
            ))}
        </ul>
    );
}
