import descriptor from 'protobufjs/ext/descriptor.js';

import type { FileDescriptor } from '../contract/file-descriptor.js';
import { wordsOfThrown } from '../words-of-thrown.js';

import { ReflectionError } from './reflection-error.js';

/** A `FileDescriptorProto` as the server sent it, in base64. */
export function decodeFile(base64: string): FileDescriptor {
    try {
        const bytes = Buffer.from(base64, 'base64');

        const file: Record<string, unknown> = descriptor.FileDescriptorProto.decode(bytes);

        return file as FileDescriptor;
    } catch (error) {
        const reason = `the server sent a descriptor that cannot be read: ${wordsOfThrown(error)}`;

        throw new ReflectionError('failed', reason);
    }
}
