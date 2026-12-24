import { collectionStore } from '@mandor/collections';
import { useEditorVariables } from '@mandor/env';
import { GraphqlOperation, GraphqlRunName } from '@mandor/graphql-editor';
import { useMessages } from '@mandor/i18n';
import type { Connection, Environment, Variable } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';
import { EditorRailRule, EditorRailSend } from '@mandor/ui';
import { useStore } from 'zustand';

import { closeComposed } from '../../../../composer/close-composed.js';
import { itemPathOfResource } from '../../../../events/item-path-of-resource.js';
import {
    operationComposerStore,
    type ComposedOperation,
} from '../../../../operation-composer/operation-composer-store.js';
import { sendOperation } from '../../../../operation-composer/send-operation.js';
import { useConnectionGraphqlSchema } from '../../hooks/useConnectionGraphqlSchema.js';
import { composerEventName } from '../../lib/composer-event-name.js';
import { composerTrail } from '../../lib/composer-trail.js';
import { ConnectionCrumbs } from './ConnectionCrumbs.js';

type GraphqlOperationHalfProps = {
    /** The operation mounted on the connection, or being written in it. */
    composed: ComposedOperation;
    connection: Connection;
    /** The environment the connection resolves its variables against. */
    environment: Environment | undefined;
    onVariablesChange: (variables: readonly Variable[]) => void;
};

/**
 * The operation mounted on a GraphQL connection: the editor of GraphiQL and Postman, with what
 * was opened from the collection or typed here in it, and the send that takes it through this
 * connection, first in the buttons beside the query. The schema it reads is the one the
 * connection chose. One just asked for, still blank, opens with the caret in its query.
 */
export function GraphqlOperationHalf({
    composed,
    connection,
    environment,
    onVariablesChange,
}: GraphqlOperationHalfProps) {
    const messages = useMessages('connections');
    const nodes = useStore(collectionStore, (state) => state.nodes);
    const schema = useConnectionGraphqlSchema(connection);
    const variables = useEditorVariables({ environment, onVariablesChange });
    const { graphql: block, resource } = composed;
    const blank = resource === '' && block.query === '' && block.variables === '';
    // The name is read back from the tree every time, so a rename lands here without the
    // composer being told: what it stored is where the operation is, not what it is called.
    const name = composerEventName(resource, composed.name, nodes);
    const crumbs = resource === '' ? [messages('operation')] : composerTrail(resource, name, nodes);

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="connection-operation">
            <ConnectionCrumbs
                closeLabel={messages('closeOperation')}
                onClose={() => {
                    closeComposed('operation', connection.id);
                }}
                parts={crumbs}
                transport={connection.transport}
            >
                <GraphqlRunName
                    operationName={block.operationName}
                    owner={resource}
                    query={block.query}
                />
            </ConnectionCrumbs>
            <GraphqlOperation
                block={block}
                focusQuery={blank}
                modelKey={`${connection.id}-${resource}`}
                onChange={(next) => {
                    operationComposerStore.getState().setGraphql(connection.id, next);
                }}
                schema={schema}
                variables={variables.editor}
            >
                <>
                    <EditorRailSend
                        label={messages('send')}
                        onClick={() => {
                            fireAndForget(
                                sendOperation(connection.id, {
                                    block,
                                    itemPath: itemPathOfResource(resource),
                                    name: name === '' ? null : name,
                                }),
                            );
                        }}
                    />
                    <EditorRailRule />
                </>
            </GraphqlOperation>
            {variables.popover}
        </div>
    );
}
