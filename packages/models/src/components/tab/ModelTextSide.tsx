import { useMessages } from '@mandor/i18n';
import { useResourceSection, useTab } from '@mandor/shell';
import { Tabs, TabsList, TabsPanel, TabsStrip, TabsTab } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { ModelDescription } from './ModelDescription.js';
import { ModelSchemaEditor } from './ModelSchemaEditor.js';

/** The description of a model and its schema. What draws a description is written inside. */
export function ModelTextSide({ children }: PropsWithChildren) {
    const messages = useMessages('models');
    const { resource } = useTab();
    const [section, setSection] = useResourceSection(resource, 'schema');

    return (
        <Tabs name="model" onValueChange={setSection} value={section}>
            <TabsStrip>
                <TabsList label={messages('textSide')}>
                    <TabsTab label={messages('doc')} value="doc" />
                    <TabsTab label={messages('schema')} value="schema" />
                </TabsList>
            </TabsStrip>
            <TabsPanel value="doc">
                <ModelDescription>{children}</ModelDescription>
            </TabsPanel>
            <TabsPanel value="schema">
                <ModelSchemaEditor />
            </TabsPanel>
        </Tabs>
    );
}
