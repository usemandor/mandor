import {
    asRecord,
    exactJsonText,
    isRecord,
    recordAt,
    selfContained,
    textAt,
} from '@mandor/interop-core';

import { payloadTypeOfContent } from '../document/content-types.js';
import { PAYLOAD_BESIDE, samplesOfTexts } from '../document/payload-samples.js';
import { sampledPayload } from '../import/payload-of-message.js';

/**
 * Takes out each example nobody wrote: the lone one of a message that says what an import makes up
 * from its payload schema when the document shows none. The schema stays, and reading the document
 * again makes the same one up.
 */
export function dropSamples(document: Record<string, unknown>): void {
    const channels = Object.values(recordAt(document, 'channels')).map(asRecord);
    const messages = [
        ...channels.flatMap((channel) => Object.values(recordAt(channel, 'messages'))),
        ...Object.values(recordAt(recordAt(document, 'components'), 'messages')),
    ];

    for (const message of messages) {
        if (isRecord(message) && isMadeUp(message, document)) {
            delete message['examples'];
        }
    }
}

function isMadeUp(message: Record<string, unknown>, document: Record<string, unknown>): boolean {
    const payload = message['payload'];
    const examples = message['examples'];

    if (!isRecord(payload) || examples === undefined || message[PAYLOAD_BESIDE] !== undefined) {
        return false;
    }

    const type = payloadTypeOfContent(textAt(message, 'contentType'));
    const shape = JSON.stringify(selfContained(payload, document), null, 2);
    const made = samplesOfTexts([sampledPayload(shape, type)], type);

    return (
        made['examples'] !== undefined &&
        exactJsonText(made['examples']) === exactJsonText(examples)
    );
}
