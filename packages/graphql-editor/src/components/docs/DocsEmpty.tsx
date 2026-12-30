import { useMessages } from '@mandor/i18n';
import { EmptyAction, EmptyActions, EmptyState } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { useGraphqlEditor } from '../../hooks/useGraphqlEditor.js';
import type { GraphqlSchemaState } from '../../lib/graphql-schema-view.js';

/**
 * The documentation with no schema to read, the way Postman's explorer waits for one: what it
 * would show, why there is nothing yet, and the ways to a schema. Asking the server is here for a
 * request that asks its server; the app writes inside the other ways it has.
 */
export function DocsEmpty({ children }: PropsWithChildren) {
    const errors = useMessages('errors');
    const labels = useMessages('graphql');
    const { view } = useGraphqlEditor();
    const said: Readonly<Record<GraphqlSchemaState, string>> = {
        failed: view.error === null ? labels('docsEmptyHelp') : errors(view.error),
        loading: labels('schemaFetching'),
        none: labels('docsEmptyHelp'),
        ready: labels('docsEmptyHelp'),
    };

    if (view.schema !== null) {
        return null;
    }

    return (
        <EmptyState description={said[view.state]} icon="graphql" title={labels('docsEmpty')}>
            <EmptyActions>
                <DocsFetch />
                {children}
            </EmptyActions>
        </EmptyState>
    );
}

/**
 * Asks the server for its schema. It is asked when the person says so: a request that fired on
 * its own at every edit of the url would reach servers nobody chose to reach. A schema of the
 * workspace asks nobody.
 */
function DocsFetch() {
    const labels = useMessages('graphql');
    const { refresh, view } = useGraphqlEditor();

    if (view.source === 'saved') {
        return null;
    }

    return (
        <EmptyAction icon="refresh" loading={view.state === 'loading'} onClick={refresh}>
            {labels('schemaFetch')}
        </EmptyAction>
    );
}
