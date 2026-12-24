import { useMessages } from '@mandor/i18n';

import type { Origin } from '@mandor/schema';
import type { SyncNotice } from '@mandor/shell';
import { Badge, InlineNameInput, StatusDot, TableRowActions } from '@mandor/ui';

import { healthDotState, type OriginHealth } from '../../lib/origin-health.js';
import { originDisplayOf } from '../../lib/origin-display.js';
import { OriginRowMenu } from '../menu/OriginRowMenu.js';

type OriginRowProps = {
    origin: Origin;
    active: boolean;
    health: OriginHealth;
    /** What the origin says of its synchronization in place of its health; `null` for a quiet one. */
    notice: SyncNotice | null;
    renaming: boolean;
    onOpen: () => void;
    onRenameRequest: () => void;
    /** Answers whether the name was worth asking main about; the input keeps the row otherwise. */
    onRenameCommit: (name: string) => boolean;
    onRenameCancel: () => void;
    onCheck: () => void;
    onEmpty: () => void;
    onRemove: () => void;
};

const NOTICE_DOTS = {
    syncConflict: 'connecting',
    syncFailed: 'error',
    syncing: 'connecting',
} as const;

const STATUS_KEYS = {
    available: 'statusAvailable',
    checking: 'statusChecking',
    reachable: 'statusReachable',
    unreachable: 'statusUnreachable',
} as const;

/**
 * One origin of the table: its glyph and host color, where the work lives, and whether it
 * answers — the state the whole redesign was after. The row is reading and marks the open one;
 * the way into another is a line of its menu.
 */
export function OriginRow({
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
}: OriginRowProps) {
    const messages = useMessages('origins');

    return (
        <tr data-active={active} data-part="origin-row">
            <td>
                <OriginName
                    active={active}
                    onCancel={onRenameCancel}
                    onCommit={onRenameCommit}
                    origin={origin}
                    renaming={renaming}
                />
            </td>
            <td className="text-text-secondary" data-part="origin-address">
                <span className="min-w-0 truncate">{origin.url ?? messages('localState')}</span>
            </td>
            <td className="gap-gap-icon-text text-text-secondary">
                <StatusDot
                    label={messages(notice ?? STATUS_KEYS[health])}
                    state={notice === null ? healthDotState(health) : NOTICE_DOTS[notice]}
                />
                <span className="min-w-0 truncate">{messages(notice ?? STATUS_KEYS[health])}</span>
            </td>
            <TableRowActions reveal="always">
                <OriginRowMenu
                    active={active}
                    onCheck={onCheck}
                    onEmpty={onEmpty}
                    onOpen={onOpen}
                    onRemove={onRemove}
                    onRename={onRenameRequest}
                    origin={origin}
                />
            </TableRowActions>
        </tr>
    );
}

function OriginName({
    active,
    onCancel,
    onCommit,
    origin,
    renaming,
}: {
    active: boolean;
    onCancel: OriginRowProps['onRenameCancel'];
    onCommit: OriginRowProps['onRenameCommit'];
    origin: OriginRowProps['origin'];
    renaming: boolean;
}) {
    const messages = useMessages('origins');
    const display = originDisplayOf(origin);
    const Glyph = display.component;

    if (renaming) {
        return (
            <InlineNameInput
                label={messages('addName')}
                onCancel={onCancel}
                onCommit={onCommit}
                value={origin.name}
            />
        );
    }

    return (
        <span className="flex min-w-0 items-center gap-gap-icon-text">
            <span
                aria-hidden="true"
                className="flex shrink-0 items-center"
                data-host={display.host}
            >
                <Glyph />
            </span>
            <span className="min-w-0 truncate">{origin.name}</span>
            <OpenMark active={active} />
        </span>
    );
}

/** The mark of the open one, after its name, which gives way before the mark does. */
function OpenMark({ active }: { active: boolean }) {
    const messages = useMessages('origins');

    if (!active) {
        return null;
    }

    return <Badge className="shrink-0">{messages('opened')}</Badge>;
}
