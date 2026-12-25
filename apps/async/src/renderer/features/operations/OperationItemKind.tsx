import { ItemBody, ItemKind, ItemMark } from '@mandor/collections';
import { GraphqlIcon, type IconComponent } from '@mandor/icons';
import { OPERATION_ITEM_KIND } from '@mandor/schema';
import { useFailureToast } from '@mandor/shell';
import { Card } from '@mandor/ui';
import { type ComponentProps, lazy, Suspense } from 'react';

import { openOperationInComposer } from '../../operation-composer/open-operation-in-composer.js';
import { operationsStore } from './operations-store.js';

/**
 * The editor of GraphQL and its language service weigh more than the rest of the window put
 * together: the sheet of an operation loads the first time one is drawn, not with the window.
 */
const OperationSheetLoaded = lazy(async () => ({
    default: (await import('./components/sheet/OperationSheet.js')).OperationSheet,
}));

/**
 * What Async knows that the collection does not: an item of kind operation is drawn by this
 * feature. Choosing an operation mounts it on an open GraphQL connection, and only when none
 * takes it does it fall through to a tab of its own.
 */
export function OperationItemKind() {
    const notifyFailure = useFailureToast();

    return (
        <ItemKind
            component={GraphqlGlyph}
            kind={OPERATION_ITEM_KIND}
            newLabel="messages:newGraphqlOperation"
            open={(resource) => openOperationInComposer(resource, notifyFailure)}
            release={(resource) => {
                operationsStore.getState().forget(resource);
            }}
        >
            <ItemBody>
                <Card>
                    <Suspense fallback={null}>
                        <OperationSheetLoaded />
                    </Suspense>
                </Card>
            </ItemBody>
            <ItemMark>
                <GraphqlGlyph size="sm" />
            </ItemMark>
        </ItemKind>
    );
}

/** The mark of the connection an operation goes through, in the colour of its brand. */
function GraphqlGlyph(appearance: ComponentProps<IconComponent>) {
    return (
        <span className="inline-flex shrink-0" data-part="operation-glyph" data-transport="graphql">
            <GraphqlIcon {...appearance} />
        </span>
    );
}
