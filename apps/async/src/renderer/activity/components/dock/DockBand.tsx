import { formatBytes, useLanguage, useMessages } from '@mandor/i18n';
import { IconButton } from '@mandor/ui';
import { use, type PropsWithChildren } from 'react';

import type { ActivityEntry } from '../../activity-entry.js';
import { directionOf } from '../../activity-tally.js';
import { DockCloseContext } from '../../dock-close.js';
import { useEntryWords } from '../../hooks/useEntryWords.js';
import { formatActivityMillis } from '../../lib/format-activity-time.js';
import { EntryMark } from '../row/EntryMark.js';

type DockBandProps = PropsWithChildren<{
    entry: ActivityEntry;
}>;

/**
 * The band over the detail of an entry. It heads it with the mark and the words of its line,
 * then what the line had no room for — what it weighed, its moment to the millisecond, how long
 * an answer took — then carries what its detail does with it, and last the way out of the dock.
 * Each detail draws it, because what it can do with the entry is its own.
 */
export function DockBand({ children, entry }: DockBandProps) {
    const language = useLanguage();
    const { facts, hint, name, title } = useEntryWords(entry);
    const crossed = directionOf(entry) !== undefined;
    const figures = [
        ...(crossed ? [formatBytes(entry.bytes, language)] : []),
        formatActivityMillis(entry.at, language),
        ...facts,
    ];

    return (
        <div
            className="flex h-section shrink-0 items-center gap-gap-tight px-pad-panel"
            data-part="activity-dock-head"
        >
            <div
                className="me-auto flex min-w-0 items-center gap-gap-control text-xs tabular-nums"
                data-part="activity-dock-summary"
            >
                <EntryMark entry={entry} label={hint} />
                <span className="shrink-0 font-semibold text-text-primary">{title}</span>
                <DockName name={name} />
                <span className="shrink-0 text-text-secondary">{figures.join(' · ')}</span>
            </div>
            {children}
            <DockClose />
        </div>
    );
}

/** The event or the operation the entry is about, when it has one. */
function DockName({ name }: { name: string | undefined }) {
    if (name === undefined) {
        return null;
    }

    return <span className="min-w-0 truncate text-text-secondary">{name}</span>;
}

function DockClose() {
    const messages = useMessages('connections');
    const close = use(DockCloseContext);

    if (close === null) {
        return null;
    }

    return <IconButton icon="close" label={messages('close')} onClick={close} size="sm" />;
}
