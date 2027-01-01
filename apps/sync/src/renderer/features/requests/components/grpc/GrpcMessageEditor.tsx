import { useEditorVariables } from '@mandor/env';
import { useEditorIssueMessage, useMessages } from '@mandor/i18n';
import type { Environment, GrpcBlock, SendableOf, Variable } from '@mandor/schema';
import { CodeEditor, EditorRailFrame, schemaLintOf, type CodeEditorHandle } from '@mandor/ui';
import { useMemo, useRef } from 'react';

import { useGrpcContract } from '../../hooks/useGrpcContract.js';
import { grpcMessageSchemaOf, grpcMethodIn } from '../../lib/grpc-methods.js';
import { GrpcMessageRail } from './GrpcMessageRail.js';

type GrpcMessageEditorProps = {
    /** The environment in force: the `{{var}}` of the message read their tone from it. */
    environment: Environment | undefined;
    request: SendableOf<'grpc'>;
    resource: string;
    onChange: (changes: { grpc: GrpcBlock }) => void;
    /** The variables the message names and nobody declared, handed over to be declared. */
    onVariablesChange: (variables: readonly Variable[]) => void;
};

/**
 * The message a gRPC call sends, as JSON. With the contract read, the type of the method says what
 * can be written: fields and enums are suggested, and what does not fit is underlined where it is.
 */
export function GrpcMessageEditor({
    environment,
    onChange,
    onVariablesChange,
    request,
    resource,
}: GrpcMessageEditorProps) {
    const labels = useMessages('grpc');
    const { ask, facts } = useGrpcContract(resource, request);
    const method = grpcMethodIn(facts.contract, request.grpc.method);
    const schema = useMemo(
        () =>
            facts.contract === null || method === undefined
                ? undefined
                : grpcMessageSchemaOf(facts.contract, method.input),
        [facts.contract, method],
    );
    const schemaLint = useMemo(() => schemaLintOf(schema), [schema]);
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
    const editor = useRef<CodeEditorHandle>(null);

    function write(message: string): void {
        onChange({ grpc: { ...request.grpc, message } });
    }

    return (
        <div className="h-full min-h-0" data-part="grpc-message">
            <EditorRailFrame>
                <div className="min-h-0 flex-1" data-part="grpc-message-content">
                    <CodeEditor
                        labels={{ editor: labels('messageEditor') }}
                        language="jsonc"
                        modelKey={`${resource}-grpc-message`}
                        onValueChange={write}
                        options={options}
                        ref={editor}
                        value={request.grpc.message}
                    />
                </div>
                <GrpcMessageRail
                    editor={editor}
                    example={method?.example}
                    onAsk={ask}
                    onExample={write}
                    text={request.grpc.message}
                    unread={facts.contract === null && request.grpc.definition === undefined}
                />
            </EditorRailFrame>
            {variables.popover}
        </div>
    );
}
