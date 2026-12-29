import { useMessages } from '@mandor/i18n';
import { useResourceSection, useTab } from '@mandor/shell';
import { Tabs, TabsList, TabsPanel, TabsStrip, TabsTab } from '@mandor/ui';

import { useModelUses } from '../../hooks/useModelUses.js';
import { countUses } from '../../lib/count-uses.js';
import { modelNameOf, modelWorkspaceOf } from '../../lib/model-resource.js';
import { READING_STRIP } from '../../lib/reading-strip.js';
import { ModelStructure } from '../structure/ModelStructure.js';
import { ModelUsesList } from '../uses/ModelUsesList.js';

/** What is read of a model: its fields, or who uses it. */
export function ModelReadingSide() {
    const messages = useMessages('models');
    const { resource } = useTab();
    const [section, setSection] = useResourceSection(resource, 'structure', READING_STRIP);
    const groups = useModelUses(modelWorkspaceOf(resource), modelNameOf(resource));

    return (
        <Tabs name="model-reading" onValueChange={setSection} value={section}>
            <TabsStrip>
                <TabsList label={messages('readingSide')}>
                    <TabsTab label={messages('structure')} value="structure" />
                    <TabsTab filled={countUses(groups) > 0} label={messages('uses')} value="uses" />
                </TabsList>
            </TabsStrip>
            <TabsPanel value="structure">
                <ModelStructure resource={resource} />
            </TabsPanel>
            <TabsPanel value="uses">
                <ModelUsesList groups={groups} of="model" />
            </TabsPanel>
        </Tabs>
    );
}
