import { Namespace, type NamespaceBase, Type } from 'protobufjs';

type Nested = Parameters<NamespaceBase['addJSON']>[0];
type Definition = Nested[string] & { nested?: Nested };

/**
 * Adds the definitions the namespace does not have yet: the files the library ships each carry
 * what they import, so two of them repeat types.
 */
export function addAbsent(namespace: NamespaceBase, nested: Nested = {}): void {
    for (const [name, definition] of Object.entries(nested) as [string, Definition][]) {
        const present = namespace.get(name);

        if (present === null) {
            namespace.addJSON({ [name]: definition });
            continue;
        }

        // A type or an enum already there is the same one; a package may still lack members.
        if (present instanceof Namespace && !(present instanceof Type)) {
            addAbsent(present, definition.nested);
        }
    }
}
