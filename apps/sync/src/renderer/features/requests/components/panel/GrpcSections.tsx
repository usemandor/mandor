import type { Environment, GrpcRequestItem, SendableOf, Variable } from '@mandor/schema';
import { useRecalledSection } from '@mandor/shell';
import { Tabs, TabsPanel } from '@mandor/ui';

import { useScriptsBroke } from '../../hooks/useScriptsBroke.js';
import { openSectionOf, sectionsOf } from '../../lib/request-section.js';
import { verdictOf } from '../../lib/section-marks.js';
import { GrpcMessageEditor } from '../grpc/GrpcMessageEditor.js';
import { GrpcSettings } from '../grpc/GrpcSettings.js';
import { RequestMetaPanels } from './RequestMetaPanels.js';
import { RequestSectionStrip } from './RequestSectionStrip.js';
import { RequestVariablePanels } from './RequestVariablePanels.js';

type GrpcSectionsProps = {
    environment: Environment | undefined;
    /** What changed in the request, as a patch: the owner decides how and when it is written. */
    onChange: (changes: Partial<GrpcRequestItem>) => void;
    /** The variables a field names and nobody declared, handed over to be declared. */
    onVariablesChange: (variables: readonly Variable[]) => void;
    request: SendableOf<'grpc'>;
    resource: string;
};

/**
 * The halves of a gRPC request: the message, opened first, and what travels with it, the metadata
 * and the auth. The method is chosen in the bar.
 */
export function GrpcSections({
    environment,
    onChange,
    onVariablesChange,
    request,
    resource,
}: GrpcSectionsProps) {
    const {
        section,
        go: setSection,
        pick,
    } = useRecalledSection({ resource, kind: 'request' }, (wanted = '') =>
        openSectionOf(wanted, request),
    );
    const scriptsBroke = useScriptsBroke(resource);

    return (
        <Tabs name="request" onValueChange={pick} value={section}>
            <RequestSectionStrip
                request={request}
                sections={sectionsOf(request)}
                verdicts={{ scripts: verdictOf(scriptsBroke) }}
            />
            <TabsPanel value="message">
                <GrpcMessageEditor
                    environment={environment}
                    onChange={onChange}
                    onVariablesChange={onVariablesChange}
                    request={request}
                    resource={resource}
                />
            </TabsPanel>
            <RequestVariablePanels
                environment={environment}
                onChange={onChange}
                onFollow={setSection}
                onVariablesChange={onVariablesChange}
                request={request}
                resource={resource}
            />
            <RequestMetaPanels onChange={onChange} request={request} resource={resource}>
                <GrpcSettings onChange={onChange} request={request} />
            </RequestMetaPanels>
        </Tabs>
    );
}
