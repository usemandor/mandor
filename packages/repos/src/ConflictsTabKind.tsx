import { shellStore, TabBody, TabKind } from '@mandor/shell';

import { ConflictsPage } from './components/conflict/ConflictsPage.js';
import { conflictsPageStore } from './lib/conflicts-page-store.js';

/** The one tab where everything that clashed in the open origin is answered. */
export function ConflictsTabKind() {
    return (
        <TabKind
            closable
            icon="warning"
            id="conflicts"
            release={() => {
                conflictsPageStore.getState().forget(shellStore.getState().conflicts);
            }}
            title={(_resource, translate) => translate('conflicts:tabTitle')}
        >
            <TabBody>
                <ConflictsPage />
            </TabBody>
        </TabKind>
    );
}
