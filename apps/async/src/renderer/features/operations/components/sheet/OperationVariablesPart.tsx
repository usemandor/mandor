import { useEditorVariables } from '@mandor/env';
import { variablesSchemaOf, type DeclaredVariable } from '@mandor/graphql';
import { useEditorIssueMessage, useMessages } from '@mandor/i18n';
import type { GraphqlBlock } from '@mandor/schema';
import {
    schemaLintOf,
    useSettledValue,
    type CodeEditorHandle,
    type EditorOptions,
} from '@mandor/ui';
import { useMemo, type Ref } from 'react';

import { SheetCode } from '../../../../sheet/components/parts/SheetCode.js';
import { SheetVariables } from '../../../../sheet/components/parts/SheetVariables.js';

type OperationVariablesPartProps = {
    block: GraphqlBlock;
    declared: readonly DeclaredVariable[];
    onChange: (block: GraphqlBlock) => void;
    ref: Ref<CodeEditorHandle>;
    resource: string;
    writing: boolean;
};

/** The variables of the operation: what it declares while read, their JSON while written. */
export function OperationVariablesPart({
    declared,
    writing,
    ...written
}: OperationVariablesPartProps) {
    if (!writing) {
        return <SheetVariables variables={declared} />;
    }

    return <VariablesText {...written} />;
}

type VariablesTextProps = Omit<OperationVariablesPartProps, 'declared' | 'writing'>;

/** The JSON of the variables, checked against what the running operation asks of them. */
function VariablesText({ block, onChange, ref, resource }: VariablesTextProps) {
    const graphql = useMessages('graphql');
    const issueMessage = useEditorIssueMessage();
    const variables = useEditorVariables({
        environment: undefined,
        // An item of a collection declares no variables of an environment: it has none.
        onVariablesChange: () => undefined,
    });
    // Parsing a long query at every key lagged the typing.
    const query = useSettledValue(block.query, resource);
    const { operationName } = block;
    const shape = useMemo(
        () => variablesSchemaOf(query, operationName, null),
        [operationName, query],
    );
    const options = useMemo<EditorOptions>(
        () => ({
            schemaLint: schemaLintOf(shape ?? undefined),
            translate: issueMessage,
            variables: variables.editor,
        }),
        [issueMessage, shape, variables.editor],
    );

    return (
        <>
            <SheetCode
                label={graphql('variables')}
                language="jsonc"
                modelKey={`operation-variables-${resource}`}
                onChange={(next) => {
                    onChange({ ...block, variables: next });
                }}
                options={options}
                ref={ref}
                value={block.variables}
            />
            {variables.popover}
        </>
    );
}
