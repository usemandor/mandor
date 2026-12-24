import { ItemBody, ItemKind } from '@mandor/collections';
import { GraphqlIcon } from '@mandor/icons';
import { OPERATION_ITEM_KIND } from '@mandor/schema';
import { Card } from '@mandor/ui';
import { lazy, Suspense } from 'react';

import { openOperationInComposer } from '../../operation-composer/open-operation-in-composer.js';
import { operationsStore } from './operations-store.js';

/**
 * The editor of GraphQL and its language service weigh more than the rest of the window put
 * together: the panel of an operation loads the first time one is drawn, not with the window.
 */
const OperationPanelLoaded = lazy(async () => ({
    default: (await import('./components/panel/OperationPanel.js')).OperationPanel,
}));

/**
 * What Async knows that the collection does not: an item of kind operation is drawn by this
 * feature. Choosing an operation mounts it on an open GraphQL connection, and only when none
 * takes it does it fall through to a tab of its own.
 */
export function OperationItemKind() {
    return (
        <ItemKind
            component={GraphqlIcon}
            kind={OPERATION_ITEM_KIND}
            newLabel="messages:newGraphqlOperation"
            open={openOperationInComposer}
            release={(resource) => {
                operationsStore.getState().forget(resource);
            }}
        >
            <ItemBody>
                <Card>
                    <Suspense fallback={null}>
                        <OperationPanelLoaded />
                    </Suspense>
                </Card>
            </ItemBody>
        </ItemKind>
    );
}
