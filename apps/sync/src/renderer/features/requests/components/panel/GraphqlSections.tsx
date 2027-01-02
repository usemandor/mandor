import { useEditorVariables } from '@mandor/env';
import {
    GraphqlDocsHalf,
    GraphqlDocsSplit,
    GraphqlEditor,
    GraphqlQueryEditors,
    GraphqlRail,
    SchemaDocs,
    SchemaImportButton,
    SchemaSourcePicker,
    type GraphqlSchemaAsk,
} from '@mandor/graphql-editor';
import type { Environment, GraphqlRequestItem, SendableOf, Variable } from '@mandor/schema';
import { useRecalledSection } from '@mandor/shell';
import { SplitHalf, Tabs, TabsPanel } from '@mandor/ui';

import { useGraphqlItemSchema } from '../../hooks/useGraphqlItemSchema.js';
import { useScriptsBroke } from '../../hooks/useScriptsBroke.js';
import { requestPartsOf } from '../../lib/request-parts.js';
import { openSectionOf, sectionsOf } from '../../lib/request-section.js';
import { RequestSettingsForm } from '../settings/RequestSettingsForm.js';
import { RequestMetaPanels } from './RequestMetaPanels.js';
import { RequestSectionBody } from './RequestSectionBody.js';
import { verdictOf } from '../../lib/section-marks.js';
import { RequestSectionStrip } from './RequestSectionStrip.js';
import { RequestVariablePanels } from './RequestVariablePanels.js';

type GraphqlSectionsProps = {
    environment: Environment | undefined;
    /** What changed in the request, as a patch: the owner decides how and when it is written. */
    onChange: (changes: Partial<GraphqlRequestItem>) => void;
    /** The variables a field names and nobody declared, handed over to be declared. */
    onVariablesChange: (variables: readonly Variable[]) => void;
    request: SendableOf<'graphql'>;
    resource: string;
};

/**
 * The halves of a GraphQL request, the way the tools people come from lay them: the operation
 * first, with the documentation of its schema beside it; then what reaches the server, and where
 * the schema is read from. It opens on the operation; the section left open is filed under the
 * resource, like any request's.
 */
export function GraphqlSections({
    environment,
    onChange,
    onVariablesChange,
    request,
    resource,
}: GraphqlSectionsProps) {
    const {
        section,
        go: setSection,
        pick,
    } = useRecalledSection({ resource, kind: 'request' }, (wanted = '') =>
        openSectionOf(wanted, request),
    );
    const schema = useGraphqlItemSchema(resource, request);
    const scriptsBroke = useScriptsBroke(resource);
    const variables = useEditorVariables({ environment, onVariablesChange });
    const workspaceId = requestPartsOf(resource)?.workspaceId;

    function choose(schemaId: string | undefined): void {
        onChange({ schema: schemaId });
    }

    return (
        <Tabs name="request" onValueChange={pick} value={section}>
            <RequestSectionStrip
                request={request}
                sections={sectionsOf(request)}
                verdicts={{ scripts: verdictOf(scriptsBroke) }}
            />
            <TabsPanel value="query">
                <div className="flex h-full min-h-0 flex-col" data-part="request-query">
                    <GraphqlEditor
                        block={request.graphql}
                        modelKey={resource}
                        onChange={(graphql) => {
                            onChange({ graphql });
                        }}
                        schema={schema}
                    >
                        <GraphqlDocsSplit>
                            <SplitHalf>
                                <GraphqlQueryEditors variables={variables.editor} />
                            </SplitHalf>
                            <GraphqlDocsHalf>
                                <SchemaDocs>
                                    <SchemaImportButton
                                        onChoose={choose}
                                        workspaceId={workspaceId}
                                    />
                                </SchemaDocs>
                            </GraphqlDocsHalf>
                        </GraphqlDocsSplit>
                        <GraphqlRail />
                    </GraphqlEditor>
                    {variables.popover}
                </div>
            </TabsPanel>
            <RequestVariablePanels
                environment={environment}
                onChange={onChange}
                onFollow={setSection}
                onVariablesChange={onVariablesChange}
                request={request}
                resource={resource}
            />
            <TabsPanel value="schema">
                <RequestSectionBody>
                    <GraphqlSchemaSource
                        ask={schema}
                        onChoose={choose}
                        schemaId={request.schema}
                        workspaceId={workspaceId}
                    />
                </RequestSectionBody>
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

type GraphqlSchemaSourceProps = {
    ask: GraphqlSchemaAsk;
    schemaId: string | undefined;
    workspaceId: string | undefined;
    onChoose: (schemaId: string | undefined) => void;
};

/** Where the schema is read from: the schemas to choose from are the ones of its workspace. */
function GraphqlSchemaSource({ ask, onChoose, schemaId, workspaceId }: GraphqlSchemaSourceProps) {
    if (workspaceId === undefined) {
        return null;
    }

    return (
        <SchemaSourcePicker
            ask={ask}
            onChoose={onChoose}
            schemaId={schemaId}
            workspaceId={workspaceId}
        />
    );
}
