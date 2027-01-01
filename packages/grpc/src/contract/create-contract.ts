import type { Root } from 'protobufjs';

import { decodeMessage, openAny } from '../json/decode-message.js';
import { encodeMessage } from '../json/encode-message.js';

import type { Contract } from './contract.js';
import { describeMessage } from './describe-message.js';
import { exampleInputOf } from './example-input-of.js';
import { listServices } from './list-services.js';

/** The contract over an already resolved root, wherever it was read from. */
export function createContract(root: Root): Contract {
    return {
        services: listServices(root),
        describeMessage: (name) => describeMessage(root.lookupType(name)),
        exampleInputOf: (name) => exampleInputOf(root.lookupType(name)),
        encode: (name, text) => encodeMessage(root.lookupType(name), text),
        decode: (name, bytes, options) => decodeMessage(root.lookupType(name), bytes, options),
        openAny: (typeUrl, bytes) => openAny(root, typeUrl, bytes),
    };
}
