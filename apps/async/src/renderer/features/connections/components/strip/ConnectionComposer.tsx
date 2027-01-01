import { useEditorVariables } from '@mandor/env';
import { useEditorIssueMessage, useMessages, useOffReasons } from '@mandor/i18n';
import { useCalledSchema } from '@mandor/models';
import { useLimitBytes } from '@mandor/prefs';
import { applyGeneratedPayload, schemaState, withSchemaToValue } from '@mandor/validate';
import type { BinaryEncoding, Environment, MessagePayloadType, Variable } from '@mandor/schema';
import { SchemaPane, schemaLintOf, useDraftState, useToast } from '@mandor/ui';
import { useMemo, type PropsWithChildren, type ReactNode } from 'react';
import { useStore } from 'zustand';

import { BinaryEncodingPalette } from '../../../../editor/BinaryEncodingPalette.js';
import { BinaryPayloadNote } from '../../../../editor/BinaryPayloadNote.js';
import { OtherPayloadForms } from '../../../../editor/OtherPayloadForms.js';
import { payloadLanguage } from '../../../../editor/payload-language.js';
import { PayloadTypePalette } from '../../../../editor/PayloadTypePalette.js';
import type { ComposerEvent } from '../../../../events/composer-events-store.js';
import { connectionsStore } from '../../connections-store.js';
import { selectTransportFor } from '../../selectors.js';
import { useComposedSchema } from '../../hooks/useComposedSchema.js';

type ConnectionComposerProps = PropsWithChildren<{
    connectionId: string;
    /** The environment whose variables the payload names, for the editor to tint them. */
    environment: Environment | undefined;
    onVariablesChange: (variables: readonly Variable[]) => void;
    /** The event being composed, or nothing while the composer holds free text. */
    event: ComposerEvent | undefined;
    /** How the bytes of a binary payload are written. */
    onBinaryEncodingChange: (binaryEncoding: BinaryEncoding) => void;
    onPayloadChange: (payload: string) => void;
    /** How the panel reads what the composer holds; the palette of the rail writes it. */
    onPayloadTypeChange: (payloadType: MessagePayloadType) => void;
    payloadType: MessagePayloadType;
}>;

/**
 * The event being composed. The text is the event's own — its file is what the composer edits,
 * and a save is what puts the two back together — so the document is keyed by the connection and
 * its event: the same event held by two views of the connection is one text, and another
 * connection composing it has its own. The schema is not edited here: it lives in the schema tab
 * beside this one, and this editor reads it to say what the payload already breaks while the body
 * is being written. The body it asks for is one button away, under the same protection every
 * generation of the app walks. What is written inside leads the rail of the editor, ahead of how
 * the payload is read and the tools of the text.
 */
export function ConnectionComposer({
    children,
    connectionId,
    environment,
    event,
    onBinaryEncodingChange,
    onVariablesChange,
    onPayloadChange,
    onPayloadTypeChange,
    payloadType,
}: ConnectionComposerProps): ReactNode {
    const messages = useMessages('connections');
    const transport = useStore(connectionsStore, selectTransportFor(connectionId));
    const issueMessage = useEditorIssueMessage();
    // The replacement is asked in the words of the editor: every place that generates, in both
    // apps, shares the question.
    const replaceWords = useMessages('editor');
    const toast = useToast();
    const limit = useLimitBytes('limits.formatMb');
    const variables = useEditorVariables({ environment, onVariablesChange });
    // Only a payload declared as JSON has a schema to generate from.
    const json = payloadType === 'json';

    // The resolver rides the options, so a change of environment reconfigures the editor once.
    const { eventResource = '', payload = '' } = event ?? {};
    // With no schema of its own, a message of a call is judged by what its method takes.
    const schema = useComposedSchema(connectionId, event);
    // Free text has no resource, before its first key and after it: one document for both.
    const documentKey =
        eventResource === ''
            ? `composer-${connectionId}`
            : `event-${connectionId}-${eventResource}`;
    const off = useOffReasons();
    // The payload is judged and written with the models the schema calls inside.
    const judged = useCalledSchema(schema).text;
    const written = useDraftState(schemaState, judged, documentKey);

    const options = useMemo(
        () => ({
            wordWrap: 'on' as const,
            variables: variables.editor,
            schemaLint: schemaLintOf(judged),
            // Every mark of the margin is read by whoever writes the payload, in their language.
            translate: issueMessage,
        }),
        [variables.editor, judged, issueMessage],
    );

    function onGenerateFromSchemaClick(): void {
        // The button is off by what was read at the last pause; the click reads the text now.
        if (schemaState(judged) !== 'ready') {
            return;
        }

        withSchemaToValue((schemaToValue) => {
            applyGeneratedPayload({
                apply: onPayloadChange,
                ask: { notify: toast.notify, words: replaceWords },
                generated: schemaToValue(judged),
                payload,
                schema: judged,
            });
        });
    }

    return (
        <div
            aria-label={messages('composer')}
            className="flex h-full min-h-0 flex-col"
            data-part="composer"
            role="group"
        >
            <SchemaPane
                editor={{
                    key: documentKey,
                    language: payloadLanguage(payloadType, payload, limit),
                    onValueChange: onPayloadChange,
                    value: payload,
                }}
                labels={{
                    editor: messages('payloadEditor'),
                    // The format the user declared is what decides: the button does not read the text.
                    format: json ? replaceWords('format') : undefined,
                    formatOff: off.format,
                    generate: messages('generateFromSchema'),
                    rail: replaceWords('rail'),
                }}
                generateOff={off.schema[written]}
                onGenerate={json ? onGenerateFromSchemaClick : undefined}
                options={options}
            >
                {children}
                <OtherPayloadForms transport={transport}>
                    <PayloadTypePalette
                        label={messages('composerLanguage')}
                        names={{
                            binary: messages('composerLanguageBinary'),
                            json: messages('composerLanguageJson'),
                            text: messages('composerLanguageText'),
                        }}
                        onValueChange={onPayloadTypeChange}
                        payloadType={payloadType}
                    />
                    <BinaryEncodingPalette
                        encoding={event?.binaryEncoding}
                        onValueChange={onBinaryEncodingChange}
                        payloadType={payloadType}
                    />
                </OtherPayloadForms>
            </SchemaPane>
            <BinaryPayloadNote
                encoding={event?.binaryEncoding}
                payload={payload}
                payloadType={payloadType}
            />
            {variables.popover}
        </div>
    );
}
