import { storedBinaryEncoding } from './binary-encoding.js';
import type { MessageFields } from './message-fields.js';

/**
 * The keys every message writes beside the envelope of the collection. All of them are named each
 * time, with nothing behind the ones the message does not have: that is what tells the writer the
 * field is gone. Leaving a key out would mean «do not touch it», which is the promise that keeps
 * the keys of the other app safe and would here keep a value somebody just erased.
 */
export function messageFieldsBody(message: MessageFields): Record<string, unknown> {
    const { binaryEncoding, description, payload, payloadType, schema } = message;

    return {
        payload: payload === '' ? undefined : payload,
        payloadType,
        binaryEncoding: storedBinaryEncoding(payloadType, binaryEncoding),
        schema: schema === '' ? undefined : schema,
        description,
    };
}
