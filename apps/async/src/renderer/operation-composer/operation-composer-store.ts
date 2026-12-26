import type { GraphqlBlock } from '@mandor/schema';
import { movedResource, scopeToOrigin } from '@mandor/shell';
import { createStore } from 'zustand';

import { type ByConnection, withComposer } from '../composer/by-connection.js';
import { composerActions } from '../composer/composer-actions.js';

/** The operation one GraphQL connection's composer is holding, and whether it still differs from its file. */
export type ComposedOperation = {
    dirty: boolean;
    graphql: GraphqlBlock;
    /** The name of the item it came from; empty for what was typed in the composer. */
    name: string;
    /** The file of the collection it came from; empty for what was typed in the composer. */
    resource: string;
};

type State = {
    byConnection: ByConnection<ComposedOperation>;
    clear: (connectionId: string) => void;
    markSaved: (connectionId: string, written: ComposedOperation) => void;
    moveOperation: (from: string, to: string) => void;
    /** Puts back the draft a composer was closed with, dirty flag included. */
    restore: (connectionId: string, operation: ComposedOperation) => void;
    reset: () => void;
    select: (connectionId: string, operation: Omit<ComposedOperation, 'dirty'>) => void;
    setGraphql: (connectionId: string, graphql: GraphqlBlock) => void;
};

/** What a composer with nothing opened holds the moment somebody types: free text, no file yet. */
const FREE_TEXT: ComposedOperation = {
    dirty: false,
    graphql: { query: '', variables: '' },
    name: '',
    resource: '',
};

function sameGraphql(a: GraphqlBlock, b: GraphqlBlock): boolean {
    return (
        a.query === b.query && a.variables === b.variables && a.operationName === b.operationName
    );
}

/**
 * What each GraphQL connection's composer holds. The connection tab owns the composer, and the
 * operation it composes is a file of the collection: typing leaves the two different until a save
 * puts them back together.
 */
export const operationComposerStore = scopeToOrigin(
    createStore<State>()((set) => ({
        ...composerActions<ComposedOperation>(set),
        /** A composer with no file behind it has no address to follow, and is left alone. */
        moveOperation: (from, to) => {
            set((state) => ({
                byConnection: Object.fromEntries(
                    Object.entries(state.byConnection).map(([connectionId, operation]) => [
                        connectionId,
                        operation === undefined || operation.resource === ''
                            ? operation
                            : {
                                  ...operation,
                                  resource: movedResource(operation.resource, from, to),
                              },
                    ]),
                ),
            }));
        },
        select: (connectionId, operation) => {
            set((state) => ({
                byConnection: withComposer(state.byConnection, connectionId, {
                    ...operation,
                    dirty: false,
                }),
            }));
        },
        setGraphql: (connectionId, graphql) => {
            set((state) => {
                const held = state.byConnection[connectionId] ?? FREE_TEXT;

                // The editor echoes what it is handed: that is no edit, and opens no draft.
                return sameGraphql(held.graphql, graphql)
                    ? state
                    : {
                          byConnection: withComposer(state.byConnection, connectionId, {
                              ...held,
                              dirty: true,
                              graphql,
                          }),
                      };
            });
        },
    })),
);
