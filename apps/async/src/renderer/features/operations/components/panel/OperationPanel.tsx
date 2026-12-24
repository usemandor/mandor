import { itemNameOf, useItem } from '@mandor/collections';
import { useEditorVariables } from '@mandor/env';
import { GraphqlOperation, GraphqlRunName, type GraphqlSchemaAsk } from '@mandor/graphql-editor';
import { useMessages } from '@mandor/i18n';
import type { ConnectionTransport, GraphqlBlock } from '@mandor/schema';
import { fireAndForget, useFailureToast, useKeepTab } from '@mandor/shell';
import { EditorRailRule } from '@mandor/ui';

import { itemPathOfResource } from '../../../../events/item-path-of-resource.js';
import { sendOperation } from '../../../../operation-composer/send-operation.js';
import { SendToConnection } from '../../../../outbound/components/panel/SendToConnection.js';
import { deliverToNewConnection } from '../../../../outbound/deliver-to-new-connection.js';
import type { OutboundTarget } from '../../../../outbound/outbound-port.js';
import { useOperation } from '../../hooks/useOperation.js';
import { scheduleOperationWrite } from '../../lib/pending-operation-write.js';

/**
 * An operation of the collection has no server to ask, so there is no schema to read and no
 * documentation to show: the query and its variables, and the way out of it.
 */
const NO_SCHEMA: GraphqlSchemaAsk = {
    facts: { cache: null, error: null, loading: false, source: 'introspection', version: 'none' },
    refresh: () => undefined,
};

/** Root of the operations feature: the only component that reads the store. Children get props. */
export function OperationPanel() {
    const { resource } = useItem();
    const connections = useMessages('connections');
    const notifyFailure = useFailureToast();
    const operation = useOperation(resource);
    const keep = useKeepTab();
    const variables = useEditorVariables({
        environment: undefined,
        // An operation of the collection declares no variables of an environment: it has none.
        onVariablesChange: () => undefined,
    });

    if (operation === undefined) {
        return null;
    }

    // Function declarations hoist above the guard, so they narrow the aliased const instead.
    const current = operation;

    // An edited operation is no longer a look the next click replaces.
    function edit(graphql: GraphqlBlock): void {
        keep();
        scheduleOperationWrite(resource, { ...current, graphql }, (code) => {
            notifyFailure(code);
        });
    }

    function onSend(target: OutboundTarget): void {
        fireAndForget(
            sendOperation(target.id, {
                block: current.graphql,
                itemPath: itemPathOfResource(resource),
                name: itemNameOf(resource, current.name),
            }),
        );
    }

    function onNewConnection(transport: ConnectionTransport): void {
        fireAndForget(
            deliverToNewConnection({
                connectionName: connections('newConnection'),
                kind: 'operation',
                name: itemNameOf(resource, current.name),
                notify: (code) => {
                    notifyFailure(code);
                },
                resource,
                transport,
            }),
        );
    }

    return (
        <div className="flex h-full min-h-0 flex-col" data-part="operation-panel">
            <div
                className="flex h-header shrink-0 items-center justify-end gap-gap-control px-pad-panel empty:hidden"
                data-part="operation-toolbar"
            >
                <GraphqlRunName
                    operationName={current.graphql.operationName}
                    owner={resource}
                    query={current.graphql.query}
                />
            </div>
            <GraphqlOperation
                block={current.graphql}
                modelKey={resource}
                onChange={edit}
                schema={NO_SCHEMA}
                variables={variables.editor}
            >
                <>
                    <SendToConnection
                        kind="operation"
                        onNewConnection={onNewConnection}
                        onSend={onSend}
                    />
                    <EditorRailRule />
                </>
            </GraphqlOperation>
            {variables.popover}
        </div>
    );
}
