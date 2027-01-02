import {
    KEY_HEADER_NAMES,
    KeyValueTable,
    keyValueLinesOf,
    requestLinesOf,
    type KeyValueColumns,
} from '@mandor/env';
import { useMessages } from '@mandor/i18n';
import type { Connection, ConnectionTransport, Environment, Variable } from '@mandor/schema';
import { originName } from '@mandor/shell';
import { useState } from 'react';

import { connectionResource } from '../../lib/connection-resource.js';
import type { ConnectionWrite } from '../../lib/pending-connection-write.js';

type SettingsHeadersSectionProps = {
    connection: Connection;
    environment: Environment | undefined;
    workspaceId: string;
    onConnectionChange: (changes: ConnectionWrite) => void;
    onVariablesChange: (variables: readonly Variable[]) => void;
};

/** The columns the headers table opens with: what each one carries, without its description. */
const OPENING_COLUMNS: KeyValueColumns = { description: false, value: true };

/** What the table is called where the headers are not those of the request that opens the line. */
const TITLES: Partial<Record<ConnectionTransport, 'sectionMetadata' | 'sectionWebSocketHeaders'>> =
    {
        grpc: 'sectionMetadata',
        mqtt: 'sectionWebSocketHeaders',
        stomp: 'sectionWebSocketHeaders',
    };

/**
 * The headers the handshake carries, as one table: each line on or off, with the type its value
 * promises, the same table the params and the headers of a request lay on.
 */
export function SettingsHeadersSection({
    connection,
    environment,
    onConnectionChange,
    onVariablesChange,
    workspaceId,
}: SettingsHeadersSectionProps) {
    const messages = useMessages('connections');
    const [columns, setColumns] = useState<KeyValueColumns>(OPENING_COLUMNS);
    const { headers } = connection;

    return (
        <div
            className="flex min-w-0 flex-col items-stretch gap-gap-control"
            data-part="headers-settings"
        >
            <p className="py-1 text-xs text-text-secondary">
                {messages('headersHelp', { variables: '{{variables}}' })}
            </p>
            <KeyValueTable
                arrival={{
                    resource: connectionResource(originName(), workspaceId, connection.id),
                    part: 'headers',
                }}
                columns={columns}
                environment={environment}
                headers
                keySuggestions={KEY_HEADER_NAMES}
                lines={keyValueLinesOf(headers)}
                onColumnsChange={setColumns}
                onLinesChange={(lines) => {
                    onConnectionChange({ headers: requestLinesOf(lines, headers) });
                }}
                onVariablesChange={onVariablesChange}
                title={messages(TITLES[connection.transport] ?? 'headers')}
                typed
            />
        </div>
    );
}
