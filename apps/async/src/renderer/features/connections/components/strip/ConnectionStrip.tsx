import { ItemPlaceContext } from '@mandor/env';
import { useMessages } from '@mandor/i18n';
import {
    type BinaryEncoding,
    type ConnectionTransport,
    type Environment,
    itemParentOf,
    type MessagePayloadType,
    type Variable,
} from '@mandor/schema';
import type { TemplateIssue } from '@mandor/validate';
import { Tabs, TabsList, TabsPanel, TabsStrip, TabsTab } from '@mandor/ui';

import { useEventBreaks } from '../../hooks/useEventBreaks.js';
import { BESIDE_LABELS, shownSectionOf } from '../../lib/open-section.js';
import type { ComposerEvent, ComposerPublish } from '../../../../events/composer-events-store.js';
import { itemPathOfResource } from '../../../../events/item-path-of-resource.js';

import { ConnectionComposer } from './ConnectionComposer.js';
import { ConnectionDescription } from './ConnectionDescription.js';
import { ConnectionPublishSettings } from './ConnectionPublishSettings.js';
import { ConnectionRailLead } from './ConnectionRailLead.js';
import { ConnectionSchema } from './ConnectionSchema.js';

type ConnectionStripProps = {
    connectionId: string;
    description: string;
    /** The environment the connection resolves its variables against. */
    environment: Environment | undefined;
    /** The event the composer holds. A connection with none shows no strip at all. */
    event: ComposerEvent | undefined;
    onBinaryEncodingChange: (binaryEncoding: BinaryEncoding) => void;
    onDescriptionChange: (description: string) => void;
    onExpectAckChange: (enabled: boolean) => void;
    onPayloadChange: (payload: string) => void;
    onSchemaChange: (schema: string) => void;
    onPayloadTypeChange: (payloadType: MessagePayloadType) => void;
    onPublishChange: (publish: ComposerPublish) => void;
    onSectionChange: (section: string) => void;
    onSend: (data: string) => void;
    onVariablesChange: (variables: readonly Variable[]) => void;
    section: string;
    payloadType: MessagePayloadType;
    transport: ConnectionTransport;
};

/**
 * The strip of the item: what it is for, and what is being sent. What is half written in one
 * section is found again, so reading the description never costs the event next to it. Sending
 * leads the rail of every section, so it is one button wherever the person is reading. The
 * configuration of the connection is not a section here anymore: it is
 * reached from the row of the collection, which is where the connection is found.
 */
export function ConnectionStrip({
    connectionId,
    description,
    environment,
    event,
    onBinaryEncodingChange,
    onDescriptionChange,
    onExpectAckChange,
    onPayloadChange,
    onSchemaChange,
    onPayloadTypeChange,
    onPublishChange,
    onSectionChange,
    onSend,
    onVariablesChange,
    section,
    payloadType,
    transport,
}: ConnectionStripProps) {
    const messages = useMessages('connections');
    const eventResource = event?.eventResource ?? '';
    const open = shownSectionOf(section, transport);
    const breaks = useEventBreaks(event, payloadType);

    function send(): void {
        onSend(event === undefined ? '' : event.payload);
    }

    /** Every section leads with the same send: written once, drawn at the head of each rail. */
    const lead = (
        <ConnectionRailLead
            connectionId={connectionId}
            expectAckEnabled={event?.expectAck?.enabled ?? false}
            onExpectAckChange={onExpectAckChange}
            onPublishChange={onPublishChange}
            onSend={send}
            publish={event?.publish}
            transport={transport}
        />
    );

    return (
        <div className="flex h-full min-h-0 flex-col" data-part="connection-strip">
            <Tabs name="connection" onValueChange={onSectionChange} value={open}>
                <TabsStrip>
                    <TabsList label={messages('sections')}>
                        <TabsTab label={messages('description')} value="description" />
                        <SchemaTab
                            broken={breaks.broken}
                            event={event}
                            label={messages('schemaPane')}
                            whole={breaks.whole}
                        />
                        <TabsTab
                            dirty={event?.dirty === true}
                            label={messages('payload')}
                            value="payload"
                        />
                        <SettingsTab transport={transport} />
                    </TabsList>
                </TabsStrip>
                <TabsPanel value="description">
                    <ConnectionDescription
                        connectionId={connectionId}
                        onChange={onDescriptionChange}
                        value={description}
                    >
                        {lead}
                    </ConnectionDescription>
                </TabsPanel>
                <TabsPanel value="payload">
                    {/* An item loaded in the composer resolves with the chain of its folder. */}
                    <ItemPlaceContext value={itemParentOf(itemPathOfResource(eventResource))}>
                        <ConnectionComposer
                            connectionId={connectionId}
                            environment={environment}
                            event={event}
                            onBinaryEncodingChange={onBinaryEncodingChange}
                            onPayloadChange={onPayloadChange}
                            onPayloadTypeChange={onPayloadTypeChange}
                            onVariablesChange={onVariablesChange}
                            payloadType={payloadType}
                        >
                            {lead}
                        </ConnectionComposer>
                    </ItemPlaceContext>
                </TabsPanel>
                <TabsPanel value="settings">
                    <ConnectionPublishSettings
                        connectionId={connectionId}
                        environment={environment}
                        onChange={onPublishChange}
                        onVariablesChange={onVariablesChange}
                        publish={event?.publish}
                        transport={transport}
                    >
                        {lead}
                    </ConnectionPublishSettings>
                </TabsPanel>
                <TabsPanel value="schema">
                    <ConnectionSchema
                        broken={breaks.broken}
                        connectionId={connectionId}
                        event={event}
                        onSchemaChange={onSchemaChange}
                        payloadType={payloadType}
                    >
                        {lead}
                    </ConnectionSchema>
                </TabsPanel>
            </Tabs>
        </div>
    );
}

/** Only a message a broker carries has settings of its own. */
function SettingsTab({ transport }: { transport: ConnectionTransport }) {
    const messages = useMessages('connections');
    const label = BESIDE_LABELS[transport];

    if (label === undefined) {
        return null;
    }

    return <TabsTab label={messages(label)} value="settings" />;
}

type SchemaTabProps = {
    broken: readonly TemplateIssue[];
    /** Every model the schema calls was judged by. */
    whole: boolean;
    event: ComposerEvent | undefined;
    label: string;
};

/** The tab of the schema points at what the payload breaks, or at a schema it keeps. */
function SchemaTab({ broken, event, label, whole }: SchemaTabProps) {
    const written = event !== undefined && event.schema.trim() !== '';

    return (
        <TabsTab
            broken={broken.length > 0}
            filled={written && whole && broken.length === 0}
            label={label}
            value="schema"
        />
    );
}
