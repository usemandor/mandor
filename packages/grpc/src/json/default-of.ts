import { Enum, type Field, MapField } from 'protobufjs';

/** By scalar keyword, and by name for the one enum that is not written as its value. */
const ZEROS: Readonly<Record<string, unknown>> = {
    string: '',
    bytes: '',
    bool: false,
    int64: '0',
    uint64: '0',
    sint64: '0',
    fixed64: '0',
    sfixed64: '0',
    '.google.protobuf.NullValue': null,
};

/** The JSON value of a field that holds its default. Messages are never asked: they are unset. */
export function defaultOf(field: Field): unknown {
    const resolved = field.resolve().resolvedType;

    if (field instanceof MapField) {
        return {};
    }

    if (field.repeated) {
        return [];
    }

    const key = resolved === null ? field.type : resolved.fullName;

    if (Object.hasOwn(ZEROS, key)) {
        return ZEROS[key];
    }

    return resolved instanceof Enum ? resolved.valuesById[0] : 0;
}
