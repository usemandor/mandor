import { useMessages } from '@mandor/i18n';
import type { MessagePayloadType } from '@mandor/schema';
import { Input } from '@mandor/ui';

import { SheetFormat } from '../../../../sheet/components/parts/SheetFormat.js';
import type { HeldMessage } from '../../lib/held-message.js';
import { MESSAGE_KINDS } from '../../lib/message-kinds.js';

const FORMATS = { binary: 'binary', json: 'json', text: 'text' } as const satisfies Record<
    MessagePayloadType,
    string
>;

type MessageStripEndProps = {
    message: HeldMessage;
    onEdit: (changes: Partial<HeldMessage>) => void;
    /** Only the body says how it is written and where it goes. */
    shown: boolean;
    writing: boolean;
};

/** What stands at the end of the row of parts beside the body. */
export function MessageStripEnd({ message, onEdit, shown, writing }: MessageStripEndProps) {
    if (!shown) {
        return null;
    }

    if (writing) {
        return <AddressField message={message} onEdit={onEdit} />;
    }

    return <Format message={message} />;
}

/** How the body is read, and whether sending it waits for an answer. */
function Format({ message }: Pick<MessageStripEndProps, 'message'>) {
    const sheet = useMessages('sheet');
    const format = sheet(FORMATS[message.payloadType]);
    const label = MESSAGE_KINDS[message.kind].awaits(message)
        ? sheet('awaits', { format })
        : format;

    return <SheetFormat label={label} text={message.payload} />;
}

/** The channel or the event the message goes out on. The tree has no room for it. */
function AddressField({ message, onEdit }: Pick<MessageStripEndProps, 'message' | 'onEdit'>) {
    const sheet = useMessages('sheet');
    const { changed, empty, label, written } = MESSAGE_KINDS[message.kind];

    return (
        <div className="ms-auto flex items-center gap-gap-control" data-part="sheet-address">
            <span aria-hidden="true" className="text-xs text-text-secondary">
                {sheet(label)}
            </span>
            <Input
                className="h-control-sm w-42 font-mono"
                label={sheet(label)}
                onValueChange={(value) => {
                    onEdit(changed(value));
                }}
                placeholder={empty === null ? message.name : sheet(empty)}
                value={written(message)}
            />
        </div>
    );
}
