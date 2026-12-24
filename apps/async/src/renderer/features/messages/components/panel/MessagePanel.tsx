import { itemNameOf, useItem } from '@mandor/collections';
import { useMessages } from '@mandor/i18n';
import { eventOfMessage, type ConnectionTransport } from '@mandor/schema';
import { fireAndForget, useFailureToast, useKeepTab, useResourceSection } from '@mandor/shell';
import { useToast, schemaLintOf } from '@mandor/ui';
import { applyGeneratedSchema, schemaOfDraft } from '@mandor/validate';

import { deliverToNewConnection } from '../../../../outbound/deliver-to-new-connection.js';
import type { OutboundTarget } from '../../../../outbound/outbound-port.js';
import { itemPathOfResource } from '../../../../events/item-path-of-resource.js';
import { wirePayload } from '../../../../events/wire-payload.js';
import type { HeldMessage } from '../../lib/held-message.js';
import { useMessage } from '../../hooks/useMessage.js';
import { DEFAULT_MESSAGE_SECTION } from '../../lib/message-section.js';
import { payloadLanguage } from '../../../../editor/payload-language.js';
import { scheduleMessageWrite } from '../../lib/pending-message-write.js';
import { sendFrame } from '../../lib/send-frame.js';

import { MessageStrip } from '../strip/MessageStrip.js';
import { MessageToolbar } from './MessageToolbar.js';

/** Root of the messages feature: the only component that reads the store. Children get props. */
export function MessagePanel() {
    const { resource } = useItem();
    const notifyFailure = useFailureToast();
    const editorWords = useMessages('editor');
    const connections = useMessages('connections');
    const toast = useToast();
    const message = useMessage(resource);
    const keep = useKeepTab();
    const [section, setSection] = useResourceSection(resource, DEFAULT_MESSAGE_SECTION);

    if (message === undefined) {
        return null;
    }

    // Function declarations hoist above the guard, so they narrow the aliased const instead.
    const current = message;

    // Only a json payload has a shape to check, and only while a schema is written to check it.
    const schemaLint = schemaLintOf(current.schema);

    // An edited event is no longer a look the next click replaces.
    function edit(changes: Partial<HeldMessage>): void {
        keep();
        scheduleMessageWrite(resource, { ...current, ...changes }, (code) => {
            notifyFailure(code);
        });
    }

    function generateSchema(): void {
        // A schema describes a json body; for text and binary there is nothing to infer.
        if (current.payloadType !== 'json') {
            return;
        }

        applyGeneratedSchema({
            apply: (schema) => {
                edit({ schema });
            },
            ask: { notify: toast.notify, words: editorWords },
            generated: schemaOfDraft(current.payload),
            payload: current.payload,
            schema: current.schema ?? '',
        });
    }

    function onSend(target: OutboundTarget): void {
        const name = itemNameOf(resource, current.name);

        fireAndForget(
            sendFrame(target.id, {
                event: eventOfMessage({ name, event: current.event }),
                origin: name,
                itemPath: itemPathOfResource(resource),
                template: wirePayload(current.payload, current.payloadType),
                asJson: current.payloadType === 'json',
                // Main is who checks the frame it resolved; the timeline mark is its answer.
                schema:
                    current.payloadType === 'json' && (current.schema ?? '').trim() !== ''
                        ? current.schema
                        : undefined,
            }),
        );
    }

    function onNewConnection(transport: ConnectionTransport): void {
        fireAndForget(
            deliverToNewConnection({
                connectionName: connections('newConnection'),
                kind: current.kind,
                name: itemNameOf(resource, current.name),
                notify: (code) => {
                    notifyFailure(code);
                },
                resource,
                transport,
            }),
        );
    }

    return (
        <div className="flex h-full min-h-0 flex-col" data-part="message-panel">
            <MessageToolbar
                message={current}
                name={itemNameOf(resource, current.name)}
                onChange={edit}
            />
            <MessageStrip
                description={current.description ?? ''}
                kind={current.kind}
                onDescriptionChange={(description) => {
                    edit({ description: description === '' ? undefined : description });
                }}
                onGenerateSchema={generateSchema}
                onNewConnection={onNewConnection}
                onPayloadChange={(payload) => {
                    edit({ payload });
                }}
                onPayloadTypeChange={(payloadType) => {
                    edit({ payloadType });
                }}
                onSchemaChange={(schema) => {
                    edit({ schema });
                }}
                onSectionChange={setSection}
                onSend={onSend}
                payload={current.payload}
                payloadLanguage={payloadLanguage(current.payloadType, current.payload)}
                payloadType={current.payloadType}
                resource={resource}
                schema={current.schema ?? ''}
                section={section}
                schemaLint={schemaLint}
            />
        </div>
    );
}
