import { Root } from 'protobufjs';
import 'protobufjs/ext/descriptor.js';

import { addBuiltIns, isBuiltIn } from './add-built-in.js';
import type { FileDescriptor } from './file-descriptor.js';

/**
 * One resolved root out of the descriptors of a server. A Google file it did not send is filled
 * in from the built-in ones, without repeating a type it did send.
 */
export function rootFromDescriptors(
    files: readonly FileDescriptor[],
    withheld: Iterable<string>,
): Root {
    const supplied = builtInFiles([...withheld].filter(isBuiltIn), files);

    return Root.fromDescriptor({ file: [...files, ...supplied] });
}

function builtInFiles(names: readonly string[], sent: readonly FileDescriptor[]): FileDescriptor[] {
    if (names.length === 0) {
        return [];
    }

    const root = new Root();

    addBuiltIns(root, names);
    root.resolveAll();

    const set = root.toDescriptor('proto3') as { file: FileDescriptor[] };

    return set.file.map((file) => withoutSent(file, sent));
}

function withoutSent(file: FileDescriptor, sent: readonly FileDescriptor[]): FileDescriptor {
    const same = sent.filter((other) => other.package === file.package);
    const taken = new Set(
        same.flatMap((other) => [...other.messageType, ...other.enumType]).map((type) => type.name),
    );

    return Object.assign(file, {
        messageType: file.messageType.filter((type) => !taken.has(type.name)),
        enumType: file.enumType.filter((type) => !taken.has(type.name)),
    });
}
