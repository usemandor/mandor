import type { FileChoices } from '@mandor/env';
import { useCalledSchema } from '@mandor/models';
import type { Environment, RequestBody, RequestBodyType, Variable } from '@mandor/schema';
import { EditorRailFrame, schemaLintOf, type CodeEditorHandle } from '@mandor/ui';
import { useMemo, useRef, type PropsWithChildren } from 'react';

import type { Generation } from '../../hooks/useBodySchemaGeneration.js';
import { useMarkedEditorOptions } from '../../hooks/useMarkedEditorOptions.js';
import { changeBodyKind } from './change-body-kind.js';
import { RequestBodyChoices } from './RequestBodyChoices.js';
import { RequestBodyRail } from './RequestBodyRail.js';
import { RequestBodyView } from './RequestBodyView.js';

type RequestBodyEditorProps = {
    body: RequestBody;
    /** The environment in force: the `{{var}}` of the body read their tone from it. */
    environment: Environment | undefined;
    /** Where the files of a form field or of a binary body are chosen. */
    files: FileChoices;
    /** The JSON Schema the body promises, as text; the margin checks the content against it. */
    bodySchema?: string | undefined;
    /** The resource that owns the text: two views of one request share the document and its undo. */
    modelKey: string;
    onChange: (body: RequestBody) => void;
    /** The body the schema asks for, or nothing for a body that has none to ask. */
    generation?: Generation | undefined;
    /** The variables the body names and nobody declared, handed over to be declared. */
    onVariablesChange: (variables: readonly Variable[]) => void;
};

/**
 * What gets sent, one editor per kind of body. The kind is a choice; the content keeps its
 * `{{var}}` as written, because resolving happens on the way out and never on disk.
 */
export function RequestBodyEditor({
    body,
    bodySchema,
    environment,
    files,
    generation,
    modelKey,
    onChange,
    onVariablesChange,
}: RequestBodyEditorProps) {
    // The schema is read on every check of the margin; one read per schema written keeps the identity.
    const judged = useCalledSchema(bodySchema).text;
    const schemaLint = useMemo(() => schemaLintOf(judged), [judged]);
    const { options, popover } = useMarkedEditorOptions(schemaLint, environment, onVariablesChange);
    const editor = useRef<CodeEditorHandle>(null);
    const onTypeChange = (type: RequestBodyType) => {
        onChange(changeBodyKind(modelKey, body, type));
    };

    return (
        <div className="h-full min-h-0" data-part="request-body-editor">
            <RequestBodyFrame onTypeChange={onTypeChange} type={body.type}>
                <RequestBodyView
                    body={body}
                    editor={editor}
                    environment={environment}
                    files={files}
                    modelKey={modelKey}
                    onChange={onChange}
                    onVariablesChange={onVariablesChange}
                    options={options}
                    type={body.type}
                />
                <RequestBodyRail
                    editor={editor}
                    generation={generation}
                    onTypeChange={onTypeChange}
                    text={'content' in body ? body.content : ''}
                    type={body.type}
                />
            </RequestBodyFrame>
            {popover}
        </div>
    );
}

type RequestBodyFrameProps = PropsWithChildren<{
    onTypeChange: (type: RequestBodyType) => void;
    type: RequestBodyType;
}>;

/**
 * The frame of the body: the view of the kind and its rail, side by side. A request without a
 * body has neither: it offers the kinds to start from, and the frame appears with the one chosen.
 */
function RequestBodyFrame({ children, onTypeChange, type }: RequestBodyFrameProps) {
    if (type === 'none') {
        return <RequestBodyChoices onChoose={onTypeChange} />;
    }

    return <EditorRailFrame>{children}</EditorRailFrame>;
}
