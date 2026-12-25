import { useItem, useItemName } from '@mandor/collections';
import { useMessages } from '@mandor/i18n';
import type { MessageItem } from '@mandor/schema';
import { useResourceSection } from '@mandor/shell';
import { TabsList, TabsPanel, TabsTab, type CodeEditorHandle } from '@mandor/ui';
import { schemaFields, type SchemaField } from '@mandor/validate';
import { useRef } from 'react';

import { SheetConnections } from '../../../../sheet/components/connections/SheetConnections.js';
import { Sheet } from '../../../../sheet/components/page/Sheet.js';
import { SheetHeader } from '../../../../sheet/components/page/SheetHeader.js';
import { SheetLead } from '../../../../sheet/components/page/SheetLead.js';
import { SheetPage } from '../../../../sheet/components/page/SheetPage.js';
import { SheetTitle } from '../../../../sheet/components/page/SheetTitle.js';
import { DescriptionPart } from '../../../../sheet/components/parts/DescriptionPart.js';
import { DescriptionTab } from '../../../../sheet/components/parts/DescriptionTab.js';
import { SheetParts } from '../../../../sheet/components/parts/SheetParts.js';
import { SheetStrip } from '../../../../sheet/components/parts/SheetStrip.js';
import { SheetRail } from '../../../../sheet/components/rail/SheetRail.js';
import { useHeldRoom } from '../../../../sheet/hooks/useHeldRoom.js';
import { useSheetMode } from '../../../../sheet/hooks/useSheetMode.js';
import { linesOf } from '../../../../sheet/lib/lines-of.js';
import { splitDescription } from '../../../../sheet/lib/split-description.js';
import { useMessage } from '../../hooks/useMessage.js';
import { useMessageEdit } from '../../hooks/useMessageEdit.js';
import { usePayloadBreaks } from '../../hooks/usePayloadBreaks.js';
import { MessagePayloadPart } from './MessagePayloadPart.js';
import { MessageRail } from './MessageRail.js';
import { MessageSchemaPart } from './MessageSchemaPart.js';
import { MessageStripEnd } from './MessageStripEnd.js';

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
function Page({ message, resource }: { message: MessageItem; resource: string }) {
    const name = useItemName(resource) ?? message.name;
    const { writing, keep, toggle } = useSheetMode(resource, message.payload.trim() === '');
    const edit = useMessageEdit(resource, message, keep);
    const editor = useRef<CodeEditorHandle>(null);
    const broken = usePayloadBreaks(message, resource);
    const description = message.description ?? '';
    const { lead, rest } = splitDescription(description);
    const schema = message.schema ?? '';
    const fields = schemaFields(schema);
    const [chosen, choose] = useResourceSection(resource, 'payload', 'sheet');
    const described = writing || rest !== '';
    const typed = writing || schema.trim() !== '';
    const shown: Readonly<Record<string, boolean>> = {
        description: described,
        payload: true,
        schema: typed,
    };
    const section = shown[chosen] === true ? chosen : 'payload';
    const room = useHeldRoom(writing, {
        lines: Math.max(linesOf(message.payload), fields === null ? linesOf(schema) : 0),
        rows: fields?.length ?? 0,
    });

    return (
        <Sheet name={name}>
            <SheetPage>
                <SheetHeader channel={message.channel} kind="message">
                    <SheetTitle name={name} resource={resource} writing={writing} />
                </SheetHeader>
                <SheetLead text={lead} />
                <SheetParts {...room} onValueChange={choose} value={section} writing={writing}>
                    <SheetStrip>
                        <Sections
                            broken={broken.length > 0}
                            described={described}
                            fields={fields}
                            typed={typed}
                        />
                        <MessageStripEnd
                            message={message}
                            onChannelChange={(channel) => {
                                // Blank is not a channel: the field leaves the file.
                                edit({ channel: channel.trim() === '' ? undefined : channel });
                            }}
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
                    <TabsPanel value="schema">
                        <MessageSchemaPart
                            broken={broken}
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
                <SheetConnections kind="message" name={name} />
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
    fields: readonly SchemaField[] | null;
    typed: boolean;
};

function Sections({ broken, described, fields, typed }: SectionsProps) {
    const sheet = useMessages('sheet');

    return (
        <TabsList label={sheet('sections')}>
            <DescriptionTab shown={described} />
            <SchemaTab broken={broken} fields={fields} shown={typed} />
            <TabsTab label={sheet('message')} value="payload" />
        </TabsList>
    );
}

type SchemaTabProps = Pick<SectionsProps, 'broken' | 'fields'> & { shown: boolean };

/** The schema, with the number of its fields when it is read as a table. */
function SchemaTab({ broken, fields, shown }: SchemaTabProps) {
    const sheet = useMessages('sheet');

    if (!shown) {
        return null;
    }

    return (
        <TabsTab broken={broken} count={fields?.length} label={sheet('schema')} value="schema" />
    );
}
