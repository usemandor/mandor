import { useMessages } from '@mandor/i18n';
import type { Origin } from '@mandor/schema';
import type { SyncNotice } from '@mandor/shell';
import {
    EntryDatum,
    EntryIcon,
    EntryMenu,
    EntryName,
    EntryNarrowNote,
    EntryNote,
    EntryOpen,
    EntryRename,
    EntryText,
    PageEntry,
    StatusDot,
} from '@mandor/ui';

import { originDisplayOf } from '../../lib/origin-display.js';
import type { OriginHealth } from '../../lib/origin-health.js';
import { originStandingOf, type OriginStanding } from '../../lib/origin-standing.js';
import { OriginRowMenu } from '../menu/OriginRowMenu.js';

type OriginEntryProps = {
    origin: Origin;
    active: boolean;
    health: OriginHealth;
    /** What the origin says of its synchronization in place of its health; `null` for a quiet one. */
    notice: SyncNotice | null;
    renaming: boolean;
    onOpen: () => void;
    onRenameRequest: () => void;
    /** Answers whether the name was worth asking main about; the input stays otherwise. */
    onRenameCommit: (name: string) => boolean;
    onRenameCancel: () => void;
    onCheck: () => void;
    onEmpty: () => void;
    onRemove: () => void;
};

// The word takes the color of its dot; a question still open stays as quiet as the rest.
const STATE_TONES = {
    connected: 'text-text-success',
    connecting: 'text-text-secondary',
    error: 'text-text-error',
} as const satisfies Record<OriginStanding['dot'], string>;

/**
 * One origin of the page: its glyph in the color of its host, where the work lives, whether it
 * answers, the way into it and its menu. The only writing it does is the rename, in place.
 */
export function OriginEntry({
    origin,
    active,
    health,
    notice,
    renaming,
    onOpen,
    onRenameRequest,
    onRenameCommit,
    onRenameCancel,
    onCheck,
    onEmpty,
    onRemove,
}: OriginEntryProps) {
    const messages = useMessages('origins');
    const standing = originStandingOf(health, notice);

    return (
        <PageEntry active={active} part="origin-row">
            <OriginMark origin={origin} />
            <EntryText>
                <OriginName
                    onRenameCancel={onRenameCancel}
                    onRenameCommit={onRenameCommit}
                    origin={origin}
                    renaming={renaming}
                />
                <EntryNote yields={standing.dot === 'error'}>
                    {origin.url ?? messages('localState')}
                </EntryNote>
                <FailingLine standing={standing} />
            </EntryText>
            <EntryDatum column="state">
                <OriginState standing={standing} />
            </EntryDatum>
            <EntryOpen
                onOpen={onOpen}
                open={active}
                openedLabel={messages('opened')}
                openLabel={messages('open')}
            />
            <EntryMenu>
                <OriginRowMenu
                    onCheck={onCheck}
                    onEmpty={onEmpty}
                    onRemove={onRemove}
                    onRename={onRenameRequest}
                    origin={origin}
                />
            </EntryMenu>
        </PageEntry>
    );
}

/** `Local` wears the color of the app; a remote one, the color of its host. */
function OriginMark({ origin }: Pick<OriginEntryProps, 'origin'>) {
    const display = originDisplayOf(origin);
    const Glyph = display.component;

    if (origin.kind === 'local') {
        return (
            <EntryIcon tone="accent">
                <Glyph size="lg" />
            </EntryIcon>
        );
    }

    return (
        <EntryIcon>
            <span className="flex items-center" data-host={display.host}>
                <Glyph size="lg" />
            </span>
        </EntryIcon>
    );
}

type OriginNameProps = Pick<
    OriginEntryProps,
    'onRenameCancel' | 'onRenameCommit' | 'origin' | 'renaming'
>;

function OriginName({ onRenameCancel, onRenameCommit, origin, renaming }: OriginNameProps) {
    const messages = useMessages('origins');

    if (renaming) {
        return (
            <EntryRename
                label={messages('addName')}
                onCancel={onRenameCancel}
                onCommit={onRenameCommit}
                value={origin.name}
            />
        );
    }

    return <EntryName>{origin.name}</EntryName>;
}

/** A narrow row has no column for the state: a failure takes the place of the address. */
function FailingLine({ standing }: { standing: OriginStanding }) {
    if (standing.dot !== 'error') {
        return null;
    }

    return (
        <EntryNarrowNote>
            <OriginState standing={standing} />
        </EntryNarrowNote>
    );
}

function OriginState({ standing }: { standing: OriginStanding }) {
    const messages = useMessages('origins');

    return (
        <>
            <StatusDot label={messages(standing.key)} state={standing.dot} />
            <span className={`min-w-0 truncate ${STATE_TONES[standing.dot]}`}>
                {messages(standing.key)}
            </span>
        </>
    );
}
