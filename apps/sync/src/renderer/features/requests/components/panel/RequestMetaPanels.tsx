import type { SendableBase } from '@mandor/schema';
import { TabsPanel } from '@mandor/ui';

import { RequestScripts } from '../scripts/RequestScripts.js';
import { RequestSettingsForm } from '../settings/RequestSettingsForm.js';
import { RequestDescription } from './RequestDescription.js';
import { RequestSectionBody } from './RequestSectionBody.js';

type RequestMetaPanelsProps = {
    /** What changed in the request, as a patch: the owner decides how and when it is written. */
    onChange: (changes: Partial<SendableBase>) => void;
    request: SendableBase;
    resource: string;
};

/**
 * The panels around what is sent, the same for every kind of request: how the send behaves, the
 * description, and the scripts that run before and after it.
 */
export function RequestMetaPanels({ onChange, request, resource }: RequestMetaPanelsProps) {
    return (
        <>
            <TabsPanel value="settings">
                <RequestSectionBody>
                    <RequestSettingsForm
                        onSettings={(settings) => {
                            onChange({ settings });
                        }}
                        settings={request.settings}
                    />
                </RequestSectionBody>
            </TabsPanel>
            {/* No air around it: the doc and its rail stand in the box the body editor does. */}
            <TabsPanel value="doc">
                <RequestDescription
                    onChange={(description) => {
                        onChange({
                            description: description.trim() === '' ? undefined : description,
                        });
                    }}
                    resource={resource}
                    value={request.description ?? ''}
                />
            </TabsPanel>
            <TabsPanel value="scripts">
                <RequestSectionBody>
                    <RequestScripts onChange={onChange} request={request} resource={resource} />
                </RequestSectionBody>
            </TabsPanel>
        </>
    );
}
