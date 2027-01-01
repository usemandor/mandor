type Named = { name: string };

/** What is read of a `FileDescriptorProto`; the rest goes to the library untouched. */
export type FileDescriptor = {
    name: string;
    package: string;
    dependency: readonly string[];
    messageType: Named[];
    enumType: Named[];
    service: Named[];
};
