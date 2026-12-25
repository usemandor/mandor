import { useEditorVariables } from '@mandor/env';
import { useMessages } from '@mandor/i18n';
import {
    CONNECTION_MAXIMA,
    GRAPHQL_PROTOCOL_CHOICES,
    type Connection,
    type Environment,
    type GraphqlOptions,
    type GraphqlProtocolChoice,
    type Variable,
} from '@mandor/schema';
import { CodeEditor, NumberInput, Select, SettingRow } from '@mandor/ui';
import { lazy, Suspense, useMemo } from 'react';

import { resolvedGraphql } from '../../lib/connection-settings.js';
import type { ConnectionWrite } from '../../lib/pending-connection-write.js';

/**
 * The picker of the schema carries the editor of GraphQL and its language service: it loads the
 * first time a dialog of a GraphQL connection draws it, not with the window.
 */
const GraphqlSchemaRowLoaded = lazy(async () => ({
    default: (await import('./GraphqlSchemaRow.js')).GraphqlSchemaRow,
}));

type GraphqlSettingsRowsProps = {
    connection: Connection;
    environment: Environment | undefined;
    onConnectionChange: (changes: ConnectionWrite) => void;
    onVariablesChange: (variables: readonly Variable[]) => void;
};

const PROTOCOL_LABELS: Record<GraphqlProtocolChoice, string> = {
    auto: 'graphqlProtocolAuto',
    'graphql-transport-ws': 'graphqlProtocolModern',
    'graphql-ws': 'graphqlProtocolLegacy',
};

/**
 * The rows a GraphQL connection dials with: the subprotocol its server speaks, what the socket
 * greets it with — its `{{variables}}` painted as anywhere else —, where the types of the server
 * come from, and then how long the server may take to confirm, beside the handshake timeout that
 * follows it. The ping that keeps the line alive is the Keepalive section's, as in any
 * transport. Every change writes the graphql group as the file has it, so the entries it does
 * not touch stay as they were.
 */
export function GraphqlSettingsRows({
    connection,
    environment,
    onConnectionChange,
    onVariablesChange,
}: GraphqlSettingsRowsProps) {
    const messages = useMessages('connections');
    const graphql = resolvedGraphql(connection);
    const variables = useEditorVariables({ environment, onVariablesChange });
    const options = useMemo(
        () => ({ lineNumbers: 'off' as const, variables: variables.editor }),
        [variables.editor],
    );

    function write(part: Partial<GraphqlOptions>): void {
        onConnectionChange({ graphql: { ...connection.graphql, ...part } });
    }

    return (
        <>
            <SettingRow help={messages('graphqlProtocolHelp')} label={messages('graphqlProtocol')}>
                <Select
                    label={messages('graphqlProtocol')}
                    onValueChange={(protocol) => {
                        write({ protocol });
                    }}
                    options={GRAPHQL_PROTOCOL_CHOICES.map((entry) => ({
                        label: messages(PROTOCOL_LABELS[entry]),
                        value: entry,
                    }))}
                    value={graphql.protocol}
                />
            </SettingRow>
            <SettingRow
                help={messages('graphqlConnectionParamsHelp', { variables: '{{variables}}' })}
                label={messages('graphqlConnectionParams')}
                stacked
            >
                <div
                    className="h-32 min-w-0 overflow-hidden rounded-md border border-border-strong"
                    data-part="graphql-connection-params"
                >
                    <CodeEditor
                        labels={{ editor: messages('graphqlConnectionParamsEditor') }}
                        language="json"
                        modelKey={`${connection.id}-graphql-connection-params`}
                        onValueChange={(connectionParams) => {
                            write({ connectionParams });
                        }}
                        options={options}
                        value={graphql.connectionParams}
                    />
                </div>
                {variables.popover}
            </SettingRow>
            <Suspense fallback={null}>
                <GraphqlSchemaRowLoaded
                    connection={connection}
                    onChoose={(schema) => {
                        write({ schema });
                    }}
                />
            </Suspense>
            <SettingRow
                help={messages('graphqlAckTimeoutHelp')}
                label={messages('graphqlAckTimeout')}
            >
                <NumberInput
                    label={messages('graphqlAckTimeout')}
                    max={CONNECTION_MAXIMA.graphql.ackTimeoutMs}
                    min={1}
                    onNumber={(ackTimeoutMs) => {
                        write({ ackTimeoutMs });
                    }}
                    unit={messages('unitMs')}
                    value={graphql.ackTimeoutMs}
                />
            </SettingRow>
        </>
    );
}
