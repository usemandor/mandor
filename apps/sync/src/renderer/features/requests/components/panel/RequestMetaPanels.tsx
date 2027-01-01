import type { SendableBase } from '@mandor/schema';
import { TabsPanel } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { RequestScripts } from '../scripts/RequestScripts.js';
import { RequestDescription } from './RequestDescription.js';
import { RequestSectionBody } from './RequestSectionBody.js';

type RequestMetaPanelsProps = PropsWithChildren<{
    /** What changed in the request, as a patch: the owner decides how and when it is written. */
    onChange: (changes: Partial<SendableBase>) => void;
    request: SendableBase;
    resource: string;
}>;

/**
 * The panels around what is sent: how the send behaves, whose settings each kind writes as the
 * children, and the description and the scripts, the same for every kind.
 */
export function RequestMetaPanels({
    children,
    onChange,
    request,
    resource,
}: RequestMetaPanelsProps) {
    return (
        <>
            <TabsPanel value="settings">
                <RequestSectionBody>{children}</RequestSectionBody>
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
