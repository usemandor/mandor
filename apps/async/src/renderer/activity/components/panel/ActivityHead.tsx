import {
    ArrowInboundIcon,
    ArrowOutboundIcon,
    ErrorIcon,
    EyeIcon,
    WarningIcon,
} from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import {
    IconButton,
    Menu,
    MenuContent,
    MenuItem,
    MenuSeparator,
    MenuTrigger,
    SearchInput,
} from '@mandor/ui';
import { useMemo, type PropsWithChildren } from 'react';

import { operationsIn } from '../../lib/operations-in.js';
import {
    isHeartbeat,
    SHOW_ALL_NARROWING,
    type TimelineNarrowing,
    type TimelineSides,
} from '../../lib/timeline-narrowing.js';
import type { ActivityEntry } from '../../activity-entry.js';
import { ActivityTally } from './ActivityTally.js';
import { KeepaliveFilterItem } from './KeepaliveFilterItem.js';
import { OperationFilterItems } from './OperationFilterItems.js';

type ActivityHeadProps = PropsWithChildren<{
    /** What the timeline holds: counted beside the title, and nothing to act on while empty. */
    entries: readonly ActivityEntry[];
    narrowing: TimelineNarrowing;
    /** Clears what the timeline holds, where the entries come from. */
    onClear: () => void;
    onNarrowingChange: (next: TimelineNarrowing) => void;
    /** Writes the timeline out of the app, where the user says. */
    onExport: () => void;
}>;

/**
 * The head of the timeline: its title with what the connection moved on the left, and nothing
 * else there. On the right, the line the search asks for leads, whatever its owner puts follows
 * it, then the filter that hides whole sides or keeps only what breaks its schema, and the two
 * actions on what the timeline holds. The state of the head is the panel's: this reads it and
 * says what changed, and the timeline draws the answer. In a narrow panel the weights beside the
 * title give way first, then what crossed, and the search takes what is left: nothing is cut.
 */
export function ActivityHead({
    children,
    entries,
    narrowing,
    onClear,
    onNarrowingChange,
    onExport,
}: ActivityHeadProps) {
    const messages = useMessages('connections');
    const sides = narrowing.sides;
    const exportable = entries.length > 0;
    const heartbeat = entries.some(isHeartbeat);
    const operations = useMemo(() => operationsIn(entries), [entries]);
    const nothingHidden =
        narrowing.query.trim() === '' &&
        !narrowing.schemaOnly &&
        narrowing.operationId === null &&
        (narrowing.keepalive || !heartbeat) &&
        sides.inbound &&
        sides.other &&
        sides.outbound;

    function toggleSide(side: keyof TimelineSides): () => void {
        return () => {
            onNarrowingChange({ ...narrowing, sides: { ...sides, [side]: !sides[side] } });
        };
    }

    function toggleSchemaOnly(): void {
        onNarrowingChange({ ...narrowing, schemaOnly: !narrowing.schemaOnly });
    }

    function toggleKeepalive(): void {
        onNarrowingChange({ ...narrowing, keepalive: !narrowing.keepalive });
    }

    function holdOperation(operationId: string | null): void {
        onNarrowingChange({ ...narrowing, operationId });
    }

    return (
        <div
            className="@container flex h-header shrink-0 items-center justify-between gap-gap-control px-pad-panel"
            data-part="activity-head"
        >
            <span className="flex min-w-0 items-center gap-gap-icon-text">
                <span
                    className="shrink-0 text-xs font-semibold text-text-primary"
                    data-part="activity-head-title"
                >
                    {messages('activityLog')}
                </span>
                <ActivityTally entries={entries} />
            </span>
            <div
                className="flex flex-1 items-center justify-end gap-gap-control"
                data-part="activity-head-actions"
            >
                <SearchInput
                    className="max-w-33 min-w-20 flex-1"
                    label={messages('search')}
                    onValueChange={(query) => {
                        onNarrowingChange({ ...narrowing, query });
                    }}
                    placeholder={messages('search')}
                    value={narrowing.query}
                />
                {children}
                <Menu checkable>
                    <MenuTrigger>
                        <IconButton icon="filter" label={messages('filter')} size="md" />
                    </MenuTrigger>
                    <MenuContent>
                        <MenuItem checked={sides.inbound} onSelect={toggleSide('inbound')}>
                            <span
                                aria-hidden="true"
                                className="flex shrink-0 items-center text-text-iris"
                            >
                                <ArrowInboundIcon size="sm" />
                            </span>
                            {messages('directionIn')}
                        </MenuItem>
                        <MenuItem checked={sides.outbound} onSelect={toggleSide('outbound')}>
                            <span
                                aria-hidden="true"
                                className="flex shrink-0 items-center text-text-info"
                            >
                                <ArrowOutboundIcon size="sm" />
                            </span>
                            {messages('directionOut')}
                        </MenuItem>
                        <MenuItem checked={sides.other} onSelect={toggleSide('other')}>
                            <span
                                aria-hidden="true"
                                className="flex shrink-0 items-center text-text-error"
                            >
                                <ErrorIcon size="sm" />
                            </span>
                            {messages('stateError')}
                        </MenuItem>
                        <MenuSeparator />
                        <MenuItem checked={narrowing.schemaOnly} onSelect={toggleSchemaOnly}>
                            <span
                                aria-hidden="true"
                                className="flex shrink-0 items-center text-text-warning"
                            >
                                <WarningIcon size="sm" />
                            </span>
                            {messages('filterSchemaOnly')}
                        </MenuItem>
                        <KeepaliveFilterItem
                            checked={narrowing.keepalive}
                            onToggle={toggleKeepalive}
                            present={heartbeat}
                        />
                        <OperationFilterItems
                            held={narrowing.operationId}
                            onHold={holdOperation}
                            operations={operations}
                        />
                        <MenuSeparator />
                        <MenuItem
                            disabled={nothingHidden}
                            onSelect={() => {
                                onNarrowingChange({ ...SHOW_ALL_NARROWING });
                            }}
                        >
                            <EyeIcon size="sm" />
                            {messages('filterShowAll')}
                        </MenuItem>
                    </MenuContent>
                </Menu>
                <IconButton
                    disabled={!exportable}
                    icon="external-link"
                    label={messages('export')}
                    onClick={onExport}
                    size="md"
                />
                <IconButton
                    disabled={!exportable}
                    icon="delete"
                    label={messages('clear')}
                    onClick={onClear}
                    size="md"
                />
            </div>
        </div>
    );
}
