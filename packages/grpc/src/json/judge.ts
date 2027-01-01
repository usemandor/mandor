import type { Message, Type } from 'protobufjs';
import protojson from 'protobufjs/ext/protojson.js';

import { wordsOfThrown } from '../words-of-thrown.js';

import { MessageError } from './message-error.js';

/** Asks the library whether a value fits, and says where when it does not. */
export function judge(type: Type, value: unknown, path: readonly string[]): Message {
    try {
        return protojson.fromJson(type, value);
    } catch (error) {
        // The library names the type and the field; the path already says which.
        throw new MessageError(path, wordsOfThrown(error).replace(/^\.?[\w.]+: /, ''));
    }
}
