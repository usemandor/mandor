import { useCalledSchema } from '@mandor/models';
import type { Environment, RequestItem, SendableOf, Variable } from '@mandor/schema';
import { useRecalledSection } from '@mandor/shell';
import { Tabs, TabsPanel, useSchemaChecker, useSettledValue } from '@mandor/ui';
import { useMemo } from 'react';

import { openSectionOf, sectionsOf } from '../../lib/request-section.js';
import { bodyVerdict } from '../../lib/request-verdict.js';
import { verdictOf } from '../../lib/section-marks.js';
import { useBodySchemaGeneration } from '../../hooks/useBodySchemaGeneration.js';
import { useScriptsBroke } from '../../hooks/useScriptsBroke.js';
import { useBodyFiles } from '../../hooks/useBodyFiles.js';
import { RequestBodyEditor } from '../body/RequestBodyEditor.js';
import { RequestBodySchema } from '../body/RequestBodySchema.js';
import { RequestSettingsForm } from '../settings/RequestSettingsForm.js';
import { RequestMetaPanels } from './RequestMetaPanels.js';

import { RequestSectionStrip } from './RequestSectionStrip.js';
import { RequestVariablePanels } from './RequestVariablePanels.js';

type HttpSectionsProps = {
    environment: Environment | undefined;
    /** What changed in the request, as a patch: the owner decides how and when it is written. */
    onChange: (changes: Partial<RequestItem>) => void;
    /** The variables a field names and nobody declared, handed over to be declared. */
    onVariablesChange: (variables: readonly Variable[]) => void;
    request: SendableOf<'request'>;
    resource: string;
};

/**
 * The halves of a request of HTTP a person edits, one tab each. Which one is open is filed under
 * the resource, so a tab moved between groups comes back on the section it was left on.
 */
export function HttpSections({
    environment,
    onChange,
    onVariablesChange,
    request,
    resource,
}: HttpSectionsProps) {
    const {
        section,
        go: setSection,
        pick,
    } = useRecalledSection({ resource, kind: 'request' }, (wanted = '') =>
        openSectionOf(wanted, request),
    );
    const { body, bodySchema } = request;
    const checked = useSchemaChecker();
    const written = useMemo(() => ({ body, bodySchema }), [body, bodySchema]);
    // Read once the typing pauses: parsing a body of megabytes at every key lagged it.
    const settled = useSettledValue(written, resource);
    const judged = useCalledSchema(settled.bodySchema);
    const broken = useMemo(
        () => (checked ? bodyVerdict(settled.body, judged.text) : []),
        [checked, judged.text, settled.body],
    );
    const generation = useBodySchemaGeneration(request, onChange, resource);
    const files = useBodyFiles(resource, body);
    const scriptsBroke = useScriptsBroke(resource);
    const verdicts = {
        schema: verdictOf(broken.length > 0, judged.whole),
        scripts: verdictOf(scriptsBroke),
    };

    return (
        <Tabs name="request" onValueChange={pick} value={section}>
            <RequestSectionStrip
                request={request}
                sections={sectionsOf(request)}
                verdicts={verdicts}
            />
            <RequestVariablePanels
                environment={environment}
                onChange={onChange}
                onFollow={setSection}
                onVariablesChange={onVariablesChange}
                request={request}
                resource={resource}
            />
            <TabsPanel value="body">
                <RequestBodyEditor
                    body={body}
                    bodySchema={bodySchema}
                    environment={environment}
                    files={files}
                    modelKey={resource}
                    onChange={(next) => {
                        onChange({ body: next });
                    }}
                    generation={generation.generateBody}
                    onVariablesChange={onVariablesChange}
                />
            </TabsPanel>
            <TabsPanel value="schema">
                <RequestBodySchema
                    body={body}
                    broken={broken}
                    generation={generation.generateSchema}
                    onSchemaChange={(next) => {
                        onChange({ bodySchema: next.trim() === '' ? undefined : next });
                    }}
                    resource={resource}
                    schema={bodySchema ?? ''}
                />
            </TabsPanel>
            <RequestMetaPanels onChange={onChange} request={request} resource={resource}>
                <RequestSettingsForm
                    onSettings={(settings) => {
                        onChange({ settings });
                    }}
                    settings={request.settings}
                />
            </RequestMetaPanels>
        </Tabs>
    );
}
