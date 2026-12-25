import { useMessages } from '@mandor/i18n';
import type { MessageItem, MessagePayloadType } from '@mandor/schema';
import { Input } from '@mandor/ui';

import { SheetFormat } from '../../../../sheet/components/parts/SheetFormat.js';

const FORMATS = { binary: 'binary', json: 'json', text: 'text' } as const satisfies Record<
    MessagePayloadType,
    string
>;

type MessageStripEndProps = {
    message: MessageItem;
    onChannelChange: (channel: string) => void;
    /** Only the body says how it is written and where it goes. */
    shown: boolean;
    writing: boolean;
};

/** What stands at the end of the row of parts beside the body. */
export function MessageStripEnd({
    message,
    onChannelChange,
    shown,
    writing,
}: MessageStripEndProps) {
    const sheet = useMessages('sheet');

    if (!shown) {
        return null;
    }

    if (writing) {
        return <ChannelField channel={message.channel ?? ''} onChange={onChannelChange} />;
    }

    return <SheetFormat label={sheet(FORMATS[message.payloadType])} text={message.payload} />;
}

type ChannelFieldProps = { channel: string; onChange: (channel: string) => void };

/** The channel the message goes out on. The tree has no room for it. */
function ChannelField({ channel, onChange }: ChannelFieldProps) {
    const sheet = useMessages('sheet');

    return (
        <div className="ms-auto flex items-center gap-gap-control" data-part="sheet-channel">
            <span aria-hidden="true" className="text-xs text-text-secondary">
                {sheet('channel')}
            </span>
            <Input
                className="h-control-sm w-42 font-mono"
                label={sheet('channel')}
                onValueChange={onChange}
                placeholder={sheet('none')}
                value={channel}
            />
        </div>
    );
}
