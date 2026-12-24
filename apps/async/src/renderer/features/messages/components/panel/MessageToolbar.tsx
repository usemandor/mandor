import { useMessages } from '@mandor/i18n';
import { Input } from '@mandor/ui';

import type { HeldMessage } from '../../lib/held-message.js';
import { MESSAGE_KINDS } from '../../lib/message-kinds.js';
import { MessageDestination } from './MessageDestination.js';

type MessageToolbarProps = {
    message: HeldMessage;
    /** What the collection calls it: the event it goes out as when it names none. */
    name: string;
    onChange: (changes: Partial<HeldMessage>) => void;
};

/**
 * What the message goes out on, and where it is going. The tree has no room for either and a row
 * that showed neither would lie by omission. How it is read and the send itself sit in the rail of
 * each section, beside the text they act on.
 */
export function MessageToolbar({ message, name, onChange }: MessageToolbarProps) {
    const messages = useMessages('messages');
    const { changed, empty, label, written } = MESSAGE_KINDS[message.kind];
    const placeholder = empty === null ? name : messages(empty);

    return (
        <div
            className="flex h-header shrink-0 items-center gap-gap-control px-pad-panel"
            data-part="message-toolbar"
        >
            <Input
                className="min-w-0 flex-1"
                label={messages(label)}
                onValueChange={(value) => {
                    onChange(changed(value));
                }}
                placeholder={placeholder}
                value={written(message)}
            />
            <MessageDestination kind={message.kind} />
        </div>
    );
}
