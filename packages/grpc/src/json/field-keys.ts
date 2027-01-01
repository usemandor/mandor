import type { Field } from 'protobufjs';

/** The key a field is written with. An extension goes by its full name in brackets. */
export function jsonKey(field: Field): string {
    const declared = field.declaringField;

    if (declared === null) {
        return field.jsonName;
    }

    return `[${declared.fullName.slice(1).replace(/[^.]+$/, declared.protoName)}]`;
}

/** Every key that names the field on input. */
export function inputKeys(field: Field): string[] {
    const declared = field.declaringField !== null;

    return declared ? [jsonKey(field)] : [field.name, jsonKey(field), field.protoName];
}
