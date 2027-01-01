import { useMessages } from '@mandor/i18n';
import type { Connection } from '@mandor/schema';
import {
    IconButton,
    Table,
    TableHead,
    TableHeaderCell,
    TableTools,
    type TableColumn,
} from '@mandor/ui';

import { useSubscriptionLines } from '../../hooks/useSubscriptionLines.js';
import type { ConnectionWrite } from '../../lib/pending-connection-write.js';
import { repeatedFilters } from '../../lib/subscription-lines.js';
import { SubscriptionRow } from './SubscriptionRow.js';

type SettingsSubscriptionsSectionProps = {
    connection: Connection;
    onConnectionChange: (changes: ConnectionWrite) => void;
};

const COLUMNS: readonly TableColumn[] = [
    { id: 'check', kind: 'fixed', size: 'check' },
    { id: 'filter', kind: 'fluid', min: 'md', weight: 2.4 },
    { id: 'qos', kind: 'fluid', min: 'sm', weight: 1 },
    { id: 'color', kind: 'fluid', min: 'sm', weight: 1.2 },
];

/** What the connection asks its broker for, each one on or off. */
export function SettingsSubscriptionsSection({
    connection,
    onConnectionChange,
}: SettingsSubscriptionsSectionProps) {
    const messages = useMessages('connections');
    const table = useSubscriptionLines(connection.subscriptions, (subscriptions) => {
        onConnectionChange({ subscriptions });
    });
    const repeated = repeatedFilters(table.lines);

    return (
        <div
            className="flex min-w-0 flex-col items-stretch gap-gap-control"
            data-part="subscription-settings"
        >
            <p className="py-1 text-xs text-text-secondary">{messages('subscriptionsHelp')}</p>
            <Table columns={COLUMNS} label={messages('sectionSubscriptions')} rowHover={false}>
                <TableHead>
                    <TableHeaderCell column="check">
                        <span className="sr-only">{messages('subscriptionOn')}</span>
                    </TableHeaderCell>
                    <TableHeaderCell column="filter">
                        {messages('subscriptionFilter')}
                    </TableHeaderCell>
                    <TableHeaderCell column="qos">{messages('qosLevel')}</TableHeaderCell>
                    <TableHeaderCell column="color">
                        {messages('subscriptionColor')}
                    </TableHeaderCell>
                    <TableTools label={messages('subscriptionActions')}>
                        <IconButton
                            icon="add"
                            label={messages('addSubscription')}
                            onClick={table.add}
                            size="sm"
                        />
                    </TableTools>
                </TableHead>
                <tbody>
                    {table.lines.map(({ id, entry }) => (
                        <SubscriptionRow
                            entry={entry}
                            key={id}
                            onEdit={(part) => {
                                table.edit(id, part);
                            }}
                            onRemove={() => {
                                table.remove(id);
                            }}
                            repeated={repeated.has(entry.destination)}
                        />
                    ))}
                </tbody>
            </Table>
        </div>
    );
}
