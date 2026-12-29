import { useMessages } from '@mandor/i18n';
import { useTab } from '@mandor/shell';
import { Tabs, TabsList, TabsPanel, TabsStrip, TabsTab } from '@mandor/ui';

import { useResponseUses } from '../../hooks/useResponseUses.js';
import { countUses } from '../../lib/count-uses.js';
import { responseNameOf, responseWorkspaceOf } from '../../lib/response-resource.js';
import { ModelUseContext, type ModelUseActions } from '../../model-use-actions.js';
import { ModelUsesList } from '../uses/ModelUsesList.js';

/** Who calls the shared response of the tab, which is all there is to read of it. */
export function ResponseReadingSide(actions: ModelUseActions) {
    return (
        <ModelUseContext value={actions}>
            <ResponseUses />
        </ModelUseContext>
    );
}

function ResponseUses() {
    const messages = useMessages('models');
    const { resource } = useTab();
    const groups = useResponseUses(responseWorkspaceOf(resource), responseNameOf(resource));

    return (
        <Tabs name="response-reading" onValueChange={() => undefined} value="uses">
            <TabsStrip>
                <TabsList label={messages('uses')}>
                    <TabsTab filled={countUses(groups) > 0} label={messages('uses')} value="uses" />
                </TabsList>
            </TabsStrip>
            <TabsPanel value="uses">
                <ModelUsesList groups={groups} of="response" />
            </TabsPanel>
        </Tabs>
    );
}
