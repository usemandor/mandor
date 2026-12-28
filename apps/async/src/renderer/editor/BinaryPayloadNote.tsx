import { useMessages } from '@mandor/i18n';
import {
    binaryBytesOf,
    type BinaryEncoding,
    type MessagePayloadType,
    sentBinaryEncoding,
} from '@mandor/schema';
import { useDeferredValue, useMemo } from 'react';

const NOTES = {
    base64: 'binaryUnreadableBase64',
    hex: 'binaryUnreadableHex',
    // Any text has bytes: there is nothing to say of it.
    text: null,
} as const satisfies Record<BinaryEncoding, string | null>;

type BinaryPayloadNoteProps = {
    encoding: BinaryEncoding | undefined;
    payload: string;
    payloadType: MessagePayloadType;
};

/**
 * Says under the editor that the payload cannot leave as it is written. Writing goes on: the
 * send is what refuses. A payload that names variables is judged once they are resolved.
 */
export function BinaryPayloadNote({
    encoding = 'text',
    payload,
    payloadType,
}: BinaryPayloadNoteProps) {
    const messages = useMessages('messages');
    const settled = useDeferredValue(payload);
    const sent = sentBinaryEncoding(payloadType, encoding);
    const note = sent === undefined ? null : NOTES[sent];
    const unreadable = useMemo(
        () => note !== null && !settled.includes('{{') && binaryBytesOf(settled, encoding) === null,
        [note, settled, encoding],
    );

    if (note === null || !unreadable) {
        return null;
    }

    return (
        <p
            className="shrink-0 px-pad-panel py-pad-cell text-xs text-text-error"
            data-part="binary-note"
        >
            {messages(note)}
        </p>
    );
}
