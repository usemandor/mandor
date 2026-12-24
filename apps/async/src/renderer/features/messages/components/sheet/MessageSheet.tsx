import { useItem, useItemName } from '@mandor/collections';
import { useMessages } from '@mandor/i18n';
import type { MessageItem, MessagePayloadType } from '@mandor/schema';
import { useResourceSection } from '@mandor/shell';
import { TabsList, TabsPanel, TabsTab } from '@mandor/ui';
import { type SchemaField, schemaFields } from '@mandor/validate';

import { payloadLanguage } from '../../../../editor/payload-language.js';
import { SheetConnections } from '../../../../sheet/components/connections/SheetConnections.js';
import { Sheet } from '../../../../sheet/components/page/Sheet.js';
import { SheetHeader } from '../../../../sheet/components/page/SheetHeader.js';
import { SheetLead } from '../../../../sheet/components/page/SheetLead.js';
import { SheetPage } from '../../../../sheet/components/page/SheetPage.js';
import { DescriptionTab } from '../../../../sheet/components/parts/DescriptionTab.js';
import { SheetCode } from '../../../../sheet/components/parts/SheetCode.js';
import { SheetDescription } from '../../../../sheet/components/parts/SheetDescription.js';
import { SheetFormat } from '../../../../sheet/components/parts/SheetFormat.js';
import { SheetParts } from '../../../../sheet/components/parts/SheetParts.js';
import { SheetSchema } from '../../../../sheet/components/parts/SheetSchema.js';
import { SheetStrip } from '../../../../sheet/components/parts/SheetStrip.js';
import { linesOf } from '../../../../sheet/lib/lines-of.js';
import { splitDescription } from '../../../../sheet/lib/split-description.js';
import { useMessage } from '../../hooks/useMessage.js';

/** The sheet of a message no connection has taken. */
export function MessageSheet() {
    const { resource } = useItem();
    const message = useMessage(resource);

    if (message === undefined) {
        return null;
    }

    return <Reading message={message} resource={resource} />;
}

const FORMATS = { binary: 'binary', json: 'json', text: 'text' } as const satisfies Record<
    MessagePayloadType,
    string
>;

/** The message as it is read: the parts it has something in, the last one open. */
function Reading({ message, resource }: { message: MessageItem; resource: string }) {
    const name = useItemName(resource) ?? message.name;
    const { lead, rest } = splitDescription(message.description ?? '');
    const schema = message.schema ?? '';
    const fields = schemaFields(schema);
    const [chosen, choose] = useResourceSection(resource, 'payload', 'sheet');
    const described = rest !== '';
    const typed = schema.trim() !== '';
    const shown: Readonly<Record<string, boolean>> = {
        description: described,
        payload: true,
        schema: typed,
    };
    const section = shown[chosen] === true ? chosen : 'payload';
    const asText = fields === null ? linesOf(schema) : 0;

    return (
        <Sheet name={name}>
            <SheetPage>
                <SheetHeader channel={message.channel} kind="message" name={name} />
                <SheetLead text={lead} />
                <SheetParts
                    lines={Math.max(linesOf(message.payload), asText)}
                    onValueChange={choose}
                    rows={fields?.length ?? 0}
                    value={section}
                >
                    <SheetStrip>
                        <Sections described={described} fields={fields} typed={typed} />
                        <Format message={message} shown={section === 'payload'} />
                    </SheetStrip>
                    <TabsPanel value="description">
                        <SheetDescription text={rest} />
                    </TabsPanel>
                    <TabsPanel value="schema">
                        <SheetSchema
                            fields={fields}
                            modelKey={`message-schema-${resource}`}
                            text={schema}
                        />
                    </TabsPanel>
                    <TabsPanel value="payload">
                        <SheetCode
                            language={payloadLanguage(message.payloadType, message.payload)}
                            modelKey={`message-payload-${resource}`}
                            value={message.payload}
                        />
                    </TabsPanel>
                </SheetParts>
                <SheetConnections kind="message" name={name} />
            </SheetPage>
        </Sheet>
    );
}

type SectionsProps = {
    described: boolean;
    fields: readonly SchemaField[] | null;
    typed: boolean;
};

function Sections({ described, fields, typed }: SectionsProps) {
    const sheet = useMessages('sheet');

    return (
        <TabsList label={sheet('sections')}>
            <DescriptionTab shown={described} />
            <SchemaTab fields={fields} shown={typed} />
            <TabsTab label={sheet('message')} value="payload" />
        </TabsList>
    );
}

/** The schema, with the number of its fields when it is read as a table. */
function SchemaTab({ fields, shown }: { fields: readonly SchemaField[] | null; shown: boolean }) {
    const sheet = useMessages('sheet');

    if (!shown) {
        return null;
    }

    return <TabsTab count={fields?.length} label={sheet('schema')} value="schema" />;
}

function Format({ message, shown }: { message: MessageItem; shown: boolean }) {
    const sheet = useMessages('sheet');

    if (!shown) {
        return null;
    }

    return <SheetFormat label={sheet(FORMATS[message.payloadType])} text={message.payload} />;
}
