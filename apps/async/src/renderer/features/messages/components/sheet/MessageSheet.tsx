import { useItem, useItemName } from '@mandor/collections';
import { useMessages } from '@mandor/i18n';
import type { ConnectionTransport } from '@mandor/schema';
import { useRecalledSection } from '@mandor/shell';
import { TabsList, TabsPanel, TabsTab, type CodeEditorHandle } from '@mandor/ui';
import { schemaFields } from '@mandor/validate';
import { useRef } from 'react';

import { SheetConnections } from '../../../../sheet/components/connections/SheetConnections.js';
import { Sheet } from '../../../../sheet/components/page/Sheet.js';
import { SheetLead } from '../../../../sheet/components/page/SheetLead.js';
import { SheetPage } from '../../../../sheet/components/page/SheetPage.js';
import { DescriptionPart } from '../../../../sheet/components/parts/DescriptionPart.js';
import { DescriptionTab } from '../../../../sheet/components/parts/DescriptionTab.js';
import { SheetParts } from '../../../../sheet/components/parts/SheetParts.js';
import { SheetStrip } from '../../../../sheet/components/parts/SheetStrip.js';
import { SheetRail } from '../../../../sheet/components/rail/SheetRail.js';
import { useHeldRoom } from '../../../../sheet/hooks/useHeldRoom.js';
import { useSheetMode } from '../../../../sheet/hooks/useSheetMode.js';
import { linesOf } from '../../../../sheet/lib/lines-of.js';
import { splitDescription } from '../../../../sheet/lib/split-description.js';
import { SHEET_KINDS } from '../../../../sheet/sheet-kinds.js';
import { BESIDE_LABELS } from '../../../connections/lib/open-section.js';
import { useMessage } from '../../hooks/useMessage.js';
import { useMessageEdit } from '../../hooks/useMessageEdit.js';
import { useMessageRetype } from '../../hooks/useMessageRetype.js';
import { usePayloadBreaks } from '../../hooks/usePayloadBreaks.js';
import type { HeldMessage } from '../../lib/held-message.js';
import { MessageHeader } from './MessageHeader.js';
import { MessagePayloadPart } from './MessagePayloadPart.js';
import { MessageRail } from './MessageRail.js';
import { MessageSchemaPart } from './MessageSchemaPart.js';
import { MessageStripEnd } from './MessageStripEnd.js';
import { TRANSPORT_SETTINGS, TransportSettings } from './TransportSettings.js';

/** The sheet of a message no connection has taken. */
export function MessageSheet() {
    const { resource } = useItem();
    const message = useMessage(resource);

    if (message === undefined) {
        return null;
    }

    return <Page key={resource} message={message} resource={resource} />;
}

/** The message as a document: read, or written in the same places. */
function Page({ message, resource }: { message: HeldMessage; resource: string }) {
    const name = useItemName(resource) ?? message.name;
    const { writing, keep, toggle } = useSheetMode(resource, message.payload.trim() === '');
    const edit = useMessageEdit(resource, message, keep);
    const retype = useMessageRetype(resource, { ...message, name }, edit);
    const editor = useRef<CodeEditorHandle>(null);
    const breaks = usePayloadBreaks(message, resource);
    const description = message.description ?? '';
    const { lead, rest } = splitDescription(description);
    const schema = message.schema ?? '';
    const fields = schemaFields(schema);
    const described = writing || rest !== '';
    const typed = writing || schema.trim() !== '';
    // Only a message a broker carries has settings, and they are fields to write.
    const { transport } = SHEET_KINDS[message.kind];
    const publishable = writing && TRANSPORT_SETTINGS[transport] !== undefined;
    const shown: Readonly<Record<string, boolean>> = {
        description: described,
        payload: true,
        schema: typed,
        settings: publishable,
    };
    const { section, pick } = useRecalledSection(
        { resource, kind: 'message', strip: 'sheet' },
        (wanted = '') => (shown[wanted] === true ? wanted : 'payload'),
    );
    const room = useHeldRoom(writing, {
        lines: Math.max(linesOf(message.payload), fields === null ? linesOf(schema) : 0),
        rows: fields?.length ?? 0,
    });

    return (
        <Sheet name={name}>
            <SheetPage>
                <MessageHeader
                    message={{ ...message, name }}
                    onRetype={retype}
                    resource={resource}
                    writing={writing}
                />
                <SheetLead text={lead} />
                <SheetParts {...room} onValueChange={pick} value={section} writing={writing}>
                    <SheetStrip>
                        <Sections
                            broken={breaks.broken.length > 0}
                            described={described}
                            filled={schema.trim() !== ''}
                            publishable={publishable}
                            transport={transport}
                            typed={typed}
                        />
                        <MessageStripEnd
                            message={{ ...message, name }}
                            onEdit={edit}
                            shown={section === 'payload'}
                            writing={writing}
                        />
                    </SheetStrip>
                    <TabsPanel value="description">
                        <DescriptionPart
                            modelKey={`message-description-${resource}`}
                            onChange={(next) => {
                                edit({ description: next === '' ? undefined : next });
                            }}
                            rest={rest}
                            value={description}
                            writing={writing}
                        />
                    </TabsPanel>
                    <TabsPanel value="settings">
                        <TransportSettings message={message} onEdit={edit} />
                    </TabsPanel>
                    <TabsPanel value="schema">
                        <MessageSchemaPart
                            broken={breaks.broken}
                            editor={editor}
                            fields={fields}
                            judged={message.payload}
                            onChange={(next) => {
                                edit({ schema: next });
                            }}
                            resource={resource}
                            text={schema}
                            writing={writing}
                        />
                    </TabsPanel>
                    <TabsPanel value="payload">
                        <MessagePayloadPart
                            message={message}
                            onChange={(payload) => {
                                edit({ payload });
                            }}
                            ref={editor}
                            resource={resource}
                            writing={writing}
                        />
                    </TabsPanel>
                </SheetParts>
                <SheetConnections kind={message.kind} name={name} />
            </SheetPage>
            <SheetRail onToggle={toggle} writing={writing}>
                <MessageRail
                    editor={editor}
                    message={message}
                    onEdit={edit}
                    resource={resource}
                    section={section}
                    writing={writing}
                />
            </SheetRail>
        </Sheet>
    );
}

type SectionsProps = {
    broken: boolean;
    described: boolean;
    /** A schema is written. */
    filled: boolean;
    publishable: boolean;
    transport: ConnectionTransport;
    typed: boolean;
};

function Sections({ broken, described, filled, publishable, transport, typed }: SectionsProps) {
    const sheet = useMessages('sheet');

    return (
        <TabsList label={sheet('sections')}>
            <DescriptionTab shown={described} />
            <SchemaTab broken={broken} filled={filled} shown={typed} />
            <TabsTab label={sheet('message')} value="payload" />
            <SettingsTab shown={publishable} transport={transport} />
        </TabsList>
    );
}

type SchemaTabProps = Pick<SectionsProps, 'broken' | 'filled'> & { shown: boolean };

/** The tab of the schema points at what the message breaks, or at a schema it keeps. */
function SchemaTab({ broken, filled, shown }: SchemaTabProps) {
    const sheet = useMessages('sheet');

    if (!shown) {
        return null;
    }

    return <TabsTab broken={broken} filled={filled} label={sheet('schema')} value="schema" />;
}

function SettingsTab({ shown, transport }: { shown: boolean; transport: ConnectionTransport }) {
    const connections = useMessages('connections');
    const label = BESIDE_LABELS[transport];

    if (!shown || label === undefined) {
        return null;
    }

    return <TabsTab label={connections(label)} value="settings" />;
}
