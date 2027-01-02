import { useEditorVariables } from '@mandor/env';
import { useEditorIssueMessage } from '@mandor/i18n';
import type { Environment, Variable } from '@mandor/schema';
import type { schemaLintOf } from '@mandor/ui';
import { useMemo } from 'react';

/**
 * What the editor of something that is sent asks of its text: what its schema underlines, the tone
 * of each `{{var}}` and every mark of the margin in the language of whoever writes.
 */
export function useMarkedEditorOptions(
    schemaLint: ReturnType<typeof schemaLintOf>,
    environment: Environment | undefined,
    onVariablesChange: (variables: readonly Variable[]) => void,
) {
    const variables = useEditorVariables({ environment, onVariablesChange });
    const issueMessage = useEditorIssueMessage();
    /** The editor compares these by identity: a new object each render would rebuild it. */
    const options = useMemo(
        () => ({
            schemaLint,
            translate: issueMessage,
            variables: variables.editor,
            wordWrap: 'on' as const,
        }),
        [issueMessage, schemaLint, variables.editor],
    );

    return { options, popover: variables.popover };
}
