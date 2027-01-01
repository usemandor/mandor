import { type Field, MapField, Type } from 'protobufjs';

/** Whether the wire tells an unset field from its default. A message is always told apart. */
export function fieldPresence(field: Field): boolean {
    if (field.repeated || field instanceof MapField) {
        return false;
    }

    // Asked first: for a member of a `oneof` the library answers with the `oneof`, not a boolean.
    const held = field.partOf !== null || field.declaringField !== null;

    if (held || field.resolve().resolvedType instanceof Type) {
        return true;
    }

    return field.hasPresence;
}
