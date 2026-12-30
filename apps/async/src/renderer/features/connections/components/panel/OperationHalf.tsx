import { useMessages } from '@mandor/i18n';
import type { Connection, Environment, Variable } from '@mandor/schema';
import { EmptyAction, EmptyActions } from '@mandor/ui';
import { lazy, Suspense } from 'react';
import { useStore } from 'zustand';

import { operationComposerStore } from '../../../../operation-composer/operation-composer-store.js';
import { NothingMounted } from './NothingMounted.js';

/**
 * The editor of GraphQL and its language service weigh more than the rest of the window put
 * together: it loads the first time a connection has an operation to draw, not with the window.
 */
const GraphqlOperationHalfLoaded = lazy(async () => ({
    default: (await import('./GraphqlOperationHalf.js')).GraphqlOperationHalf,
}));

/** An operation written in the connection: free text, with no file behind it. */
const BLANK = { graphql: { query: '', variables: '' }, name: '', resource: '' };

type OperationHalfProps = {
    connection: Connection;
    /** The environment the connection resolves its variables against. */
    environment: Environment | undefined;
    onVariablesChange: (variables: readonly Variable[]) => void;
};

/**
 * The half of a GraphQL connection: the operation it has mounted, or what shows while it has
 * none, with the way to write one by hand.
 */
export function OperationHalf({ connection, environment, onVariablesChange }: OperationHalfProps) {
    const messages = useMessages('connections');
    const composed = useStore(operationComposerStore, (state) => state.byConnection[connection.id]);

    if (composed === undefined) {
        return (
            <NothingMounted transport={connection.transport}>
                <EmptyActions>
                    <EmptyAction
                        icon="edit"
                        onClick={() => {
                            operationComposerStore.getState().select(connection.id, BLANK);
                        }}
                    >
                        {messages('writeOperation')}
                    </EmptyAction>
                </EmptyActions>
            </NothingMounted>
        );
    }

    return (
        <Suspense fallback={null}>
            <GraphqlOperationHalfLoaded
                composed={composed}
                connection={connection}
                environment={environment}
                onVariablesChange={onVariablesChange}
            />
        </Suspense>
    );
}
