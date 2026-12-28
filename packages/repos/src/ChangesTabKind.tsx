import { CHANGES_TAB_KIND, TabBody, TabKind } from '@mandor/shell';

import { ChangesPage } from './components/changes/ChangesPage.js';
import { changesPageStore } from './lib/changes-page-store.js';

/** The one tab where the history of an origin is read and taken back. */
export function ChangesTabKind() {
    return (
        <TabKind
            closable
            icon="history"
            id={CHANGES_TAB_KIND}
            release={() => {
                changesPageStore.getState().reset();
            }}
            title={(_resource, translate) => translate('changes:tabTitle')}
        >
            <TabBody>
                <ChangesPage />
            </TabBody>
        </TabKind>
    );
}
