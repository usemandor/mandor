import {
    CollectionRowAction,
    CollectionsSection,
    CollectionsSectionAction,
    WorkspaceSearch,
} from '@mandor/collections';
import { DocsSection, workspaceDocEntries } from '@mandor/docs';
import { openManagedEnvironments, workspaceEnvironmentEntries } from '@mandor/env';
import { ModelsSection, workspaceModelEntries } from '@mandor/models';

import { ExampleRowActions, RequestExampleRowActions } from '../features/requests/index.js';
import { SyncExportAction } from './SyncExportAction.js';
import { SyncExportLine } from './SyncExportLine.js';
import { SyncImportAction } from './SyncImportAction.js';

const SEARCH_SOURCES = [workspaceDocEntries, workspaceModelEntries, workspaceEnvironmentEntries];

/**
 * The lateral of Mandor Request: the collection of the workspace and its documentation, in that
 * order. No connections section — a connection is of Async. The searcher is not in the list:
 * it is the header of the bar, and collection declares it.
 *
 * The collections carry the door of the documents: importing from the header, exporting from the
 * menu of each collection.
 */
export function SyncSidebarSections() {
    return (
        <>
            <CollectionsSection order={20}>
                <CollectionsSectionAction id="import">
                    <SyncImportAction />
                </CollectionsSectionAction>
                <CollectionsSectionAction id="export">
                    <SyncExportAction />
                </CollectionsSectionAction>
                <CollectionRowAction id="export" kind="collection">
                    <SyncExportLine />
                </CollectionRowAction>
                <CollectionRowAction id="request-examples" kind="item">
                    <RequestExampleRowActions />
                </CollectionRowAction>
                <CollectionRowAction id="example-as-request" kind="example">
                    <ExampleRowActions />
                </CollectionRowAction>
            </CollectionsSection>
            <DocsSection order={10} />
            <ModelsSection order={25} />
            <WorkspaceSearch openEnvironment={openManagedEnvironments} sources={SEARCH_SOURCES} />
        </>
    );
}
