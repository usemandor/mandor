import { useEditorIssueMessage, useMessages, useOffReasons, useSchemaWords } from '@mandor/i18n';
import {
    applyGeneratedPayload,
    payloadState,
    schemaState,
    withSchemaToValue,
} from '@mandor/validate';
import type { ConnectionTransport, MessagePayloadType } from '@mandor/schema';
import {
    EditorRailRule,
    SchemaPane,
    Tabs,
    TabsList,
    TabsPanel,
    TabsStrip,
    TabsTab,
    useDraftState,
    useSchemaChecker,
    useSettledValue,
    useToast,
    type EditorLanguage,
    type EditorOptions,
} from '@mandor/ui';
import { useMemo } from 'react';

import type { MessageKind } from '../../../../composer/composed-kind.js';
import { PayloadTypePalette } from '../../../../editor/PayloadTypePalette.js';
import { SendToConnection } from '../../../../outbound/components/panel/SendToConnection.js';
import type { OutboundTarget } from '../../../../outbound/outbound-port.js';
import { schemaVerdict } from '../../../../outbound/schema-verdict.js';

import { MessageDescription } from './MessageDescription.js';

type MessageStripProps = {
    description: string;
    /** Which message this is, and with it which connections send it. */
    kind: MessageKind;
    onDescriptionChange: (description: string) => void;
    onGenerateSchema: () => void;
    onNewConnection: (transport: ConnectionTransport) => void;
    onPayloadChange: (payload: string) => void;
    onPayloadTypeChange: (payloadType: MessagePayloadType) => void;
    onSchemaChange: (schema: string) => void;
    onSectionChange: (section: string) => void;
    onSend: (target: OutboundTarget) => void;
    payload: string;
    payloadLanguage: EditorLanguage;
    payloadType: MessagePayloadType;
    resource: string;
    schema: string;
    section: string;
    /** How the payload is checked against its schema, or nothing when nobody checks it. */
    schemaLint?: EditorOptions['schemaLint'];
};

/**
 * The strip of the item: what it is for, what gets sent, and the shape it must meet. The three
 * sections stay mounted one at a time, and the documents they hold live by their key, so
 * switching tabs never costs a text that was half written. The payload section generates from
 * the schema, and the schema section from the body: both walk the same protection, which is
 * why the generation of the body happens here, where the two documents meet. The schema
 * section lists, under its text, the rules the payload breaks. Every section leads its rail with
 * the same send and the way the payload is read: the message has no destination of its own, so
 * they are not a part of the line over the strip.
 */
export function MessageStrip({
    description,
    kind,
    onDescriptionChange,
    onGenerateSchema,
    onNewConnection,
    onPayloadChange,
    onPayloadTypeChange,
    onSchemaChange,
    onSectionChange,
    onSend,
    payload,
    payloadLanguage,
    payloadType,
    resource,
    schema,
    section,
    schemaLint,
}: MessageStripProps) {
    const messages = useMessages('messages');
    const issueMessage = useEditorIssueMessage();
    const editorWords = useMessages('editor');
    const schemaWords = useSchemaWords();
    const toast = useToast();
    // Every mark of the margin — the shape of the payload and the syntax of it — is read here.
    const options: EditorOptions = {
        translate: issueMessage,
        wordWrap: 'on',
        ...(schemaLint === undefined ? {} : { schemaLint }),
    };

    function onGeneratePayload(): void {
        // The button is off by what was read at the last pause; the click reads the text now.
        if (schemaState(schema) !== 'ready') {
            return;
        }

        withSchemaToValue((schemaToValue) => {
            applyGeneratedPayload({
                apply: onPayloadChange,
                ask: { notify: toast.notify, words: editorWords },
                generated: schemaToValue(schema),
                payload,
                schema,
            });
        });
    }

    // Only a json body has a shape to meet, and only a written schema has one to generate from.
    const generatesSchema = payloadLanguage === 'jsonc';
    const checked = useSchemaChecker();
    const written = useMemo(() => ({ payload, schema }), [payload, schema]);
    // Read once the typing pauses: parsing a payload of megabytes at every key lagged it.
    const settled = useSettledValue(written, resource);
    const broken = useMemo(
        () =>
            checked
                ? schemaVerdict({ ...settled, payloadType: generatesSchema ? 'json' : 'text' })
                : [],
        [checked, generatesSchema, settled],
    );

    // What each generation reads, and why it is off when that is not there to read.
    const off = useOffReasons();
    const schemaRead = useDraftState(schemaState, schema, resource);
    const payloadRead = useDraftState(payloadState, payload, resource);

    const lead = (
        <>
            <SendToConnection kind={kind} onNewConnection={onNewConnection} onSend={onSend} />
            <PayloadTypePalette
                label={messages('payloadTypeLabel')}
                names={{
                    binary: messages('payloadTypeBinary'),
                    json: messages('payloadTypeJson'),
                    text: messages('payloadTypeText'),
                }}
                onValueChange={onPayloadTypeChange}
                payloadType={payloadType}
            />
            <EditorRailRule />
        </>
    );

    return (
        <div className="flex h-full min-h-0 flex-col" data-part="message-strip">
            <Tabs onValueChange={onSectionChange} value={section}>
                <TabsStrip>
                    <TabsList label={messages('sections')}>
                        <TabsTab label={messages('description')} value="description" />
                        <TabsTab
                            broken={broken.length > 0}
                            filled={schema.trim() !== '' && broken.length === 0}
                            label={messages('schemaPane')}
                            value="schema"
                        />
                        <TabsTab label={messages('payload')} value="payload" />
                    </TabsList>
                </TabsStrip>
                <TabsPanel value="description">
                    <MessageDescription
                        onChange={onDescriptionChange}
                        resource={resource}
                        value={description}
                    >
                        {lead}
                    </MessageDescription>
                </TabsPanel>
                <TabsPanel value="payload">
                    <SchemaPane
                        editor={{
                            key: `message-payload-${resource}`,
                            language: payloadLanguage,
                            onValueChange: onPayloadChange,
                            value: payload,
                        }}
                        labels={{
                            editor: messages('payloadEditor'),
                            // The declared type decides: the button does not read the text.
                            format: generatesSchema ? editorWords('format') : undefined,
                            formatOff: off.format,
                            generate: messages('generateFromSchema'),
                            rail: editorWords('rail'),
                        }}
                        generateOff={off.schema[schemaRead]}
                        onGenerate={generatesSchema ? onGeneratePayload : undefined}
                        options={options}
                    >
                        {lead}
                    </SchemaPane>
                </TabsPanel>
                <TabsPanel value="schema">
                    <SchemaPane
                        editor={{
                            key: `message-schema-${resource}`,
                            language: 'json',
                            onValueChange: onSchemaChange,
                            value: schema,
                        }}
                        issues={schemaWords.issues(editorWords('schemaSubjectPayload'), broken)}
                        judged={payload}
                        labels={{
                            ...schemaWords.pane,
                            editor: messages('schemaEditor'),
                            generate: messages('schemaPaneGenerate'),
                        }}
                        generateOff={off.payload[payloadRead]}
                        onGenerate={generatesSchema ? onGenerateSchema : undefined}
                        options={{ wordWrap: options.wordWrap }}
                    >
                        {lead}
                    </SchemaPane>
                </TabsPanel>
            </Tabs>
        </div>
    );
}
