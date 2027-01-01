import type { Type } from 'protobufjs';

import { judge } from './judge.js';
import { normaliseMessage } from './normalise-message.js';
import { parseJsonText } from './parse-json-text.js';

/** JSON text to wire bytes; nothing typed is left out without an error. */
export function encodeMessage(type: Type, text: string): Uint8Array {
    const value = normaliseMessage(type, parseJsonText(text), []);

    return type.encode(judge(type, value, [])).finish();
}
