import { FileField, type FileChoices } from '@mandor/env';
import { useMessages } from '@mandor/i18n';
import type {
    Environment,
    RequestBody,
    RequestBodyOf,
    RequestBodyType,
    Variable,
} from '@mandor/schema';
import { CodeEditor, type CodeEditorHandle, type EditorOptions } from '@mandor/ui';
import type { ComponentType, PropsWithChildren, RefObject } from 'react';

import { RequestPairs } from '../pairs/RequestPairs.js';
import { LANGUAGE_OF_BODY } from './body-kinds.js';
import { RequestFormFields } from './RequestFormFields.js';

/** What the view of each kind of body is handed: its body, and what the editor holds for it. */
export type BodyViewProps<T extends RequestBodyType> = {
    body: RequestBodyOf<T>;
    editor: RefObject<CodeEditorHandle | null>;
    environment: Environment | undefined;
    /** Where the files of a form field or of a binary body are chosen. */
    files: FileChoices;
    modelKey: string;
    onChange: (body: RequestBody) => void;
    onVariablesChange: (variables: readonly Variable[]) => void;
    options: EditorOptions;
};

/**
 * The air of a body that is not an editor: tables and one line stand off the edges of the card,
 * and a form taller than the panel scrolls inside it instead of running under the card.
 */
function BodyFields({ children }: PropsWithChildren) {
    return (
        <div
            className="h-full min-h-0 overflow-y-auto px-pad-panel py-pad-control"
            data-part="request-body-fields"
        >
            {children}
        </div>
    );
}

/** A binary body is one file, the one each person chooses on their computer. */
function BinaryBody({ body, files, onChange }: BodyViewProps<'binary'>) {
    return (
        <BodyFields>
            <div className="flex min-w-0 items-center" data-part="request-body-file">
                <FileField
                    files={files}
                    multiple={false}
                    named={{ local: body.local, value: body.file }}
                    onChange={([chosen]) => {
                        if (chosen === undefined) {
                            return;
                        }

                        const { local, value } = chosen;
                        const field = local === undefined ? {} : { local };

                        onChange({ file: value, type: 'binary', ...field });
                    }}
                />
            </div>
        </BodyFields>
    );
}

/** A body written as text, in the editor of the language it speaks. */
function TextBody({
    body,
    editor,
    modelKey,
    onChange,
    options,
}: BodyViewProps<'json' | 'text' | 'xml'>) {
    const labels = useMessages('requests');

    return (
        <div className="min-h-0 flex-1" data-part="request-body-content">
            <CodeEditor
                labels={{
                    editor: labels('bodyEditor'),
                }}
                language={LANGUAGE_OF_BODY[body.type]}
                modelKey={`${modelKey}-body`}
                onValueChange={(content) => {
                    onChange({ ...body, content });
                }}
                options={options}
                ref={editor}
                value={body.content}
            />
        </div>
    );
}

/** The pairs of a url-encoded body, written as the lines of a table. */
function UrlencodedBody({
    body,
    environment,
    onChange,
    onVariablesChange,
}: BodyViewProps<'urlencoded'>) {
    const labels = useMessages('requests');

    return (
        <BodyFields>
            <RequestPairs
                part="fields"
                environment={environment}
                lines={body.fields}
                onChange={(fields) => {
                    onChange({ fields, type: 'urlencoded' });
                }}
                onVariablesChange={onVariablesChange}
                title={labels('bodyUrlencoded')}
            />
        </BodyFields>
    );
}

/** The fields of a multipart form, text and files alike. */
function FormBody({
    body,
    environment,
    files,
    onChange,
    onVariablesChange,
}: BodyViewProps<'form'>) {
    return (
        <BodyFields>
            <RequestFormFields
                environment={environment}
                fields={body.fields}
                files={files}
                onChange={(fields) => {
                    onChange({ fields, type: 'form' });
                }}
                onVariablesChange={onVariablesChange}
            />
        </BodyFields>
    );
}

/** A request without a body has nothing to write. */
function NoBody(): null {
    return null;
}

const BODY_VIEWS: { readonly [T in RequestBodyType]: ComponentType<BodyViewProps<T>> } = {
    binary: BinaryBody,
    form: FormBody,
    json: TextBody,
    none: NoBody,
    text: TextBody,
    urlencoded: UrlencodedBody,
    xml: TextBody,
};

/** The view of the kind the body is, handed the body of that kind. */
export function RequestBodyView<T extends RequestBodyType>(props: BodyViewProps<T> & { type: T }) {
    const View: ComponentType<BodyViewProps<T>> = BODY_VIEWS[props.type];

    return <View {...props} />;
}
