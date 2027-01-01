import { Enum, type Field, MapField, Type } from 'protobufjs';

/** How deep an example goes before leaving a message empty. */
const MAX_DEPTH = 6;

const SCALARS: Readonly<Record<string, unknown>> = {
    bool: false,
    string: '',
    bytes: '',
    int64: '0',
    uint64: '0',
    sint64: '0',
    fixed64: '0',
    sfixed64: '0',
};

const WELL_KNOWN: Readonly<Record<string, unknown>> = {
    '.google.protobuf.Any': {},
    '.google.protobuf.Timestamp': '1970-01-01T00:00:00Z',
    '.google.protobuf.Duration': '0s',
    '.google.protobuf.FieldMask': '',
    '.google.protobuf.Struct': {},
    '.google.protobuf.Value': null,
    '.google.protobuf.ListValue': [],
};

/** An input to start from: every field with its empty value. */
export function exampleInputOf(type: Type): unknown {
    return messageExample(type, []);
}

function messageExample(type: Type, seen: readonly Type[]): unknown {
    if (Object.hasOwn(WELL_KNOWN, type.fullName)) {
        return WELL_KNOWN[type.fullName];
    }

    const wrapped = wrapperOf(type);

    if (wrapped !== undefined) {
        return scalarExample(wrapped);
    }

    if (seen.includes(type) || seen.length >= MAX_DEPTH) {
        return {};
    }

    const inner = [...seen, type];
    const fields = type.fieldsArray.filter(isFirstOfItsOneof);

    return Object.fromEntries(fields.map((field) => [field.jsonName, fieldExample(field, inner)]));
}

/** The scalar a `google.protobuf` wrapper stands for. */
function wrapperOf(type: Type): string | undefined {
    const wrapper = /^\.google\.protobuf\.\w+Value$/.test(type.fullName);

    return wrapper ? type.fieldsById[1]?.type : undefined;
}

/** A oneof takes one member: naming two would not be sendable. */
function isFirstOfItsOneof(field: Field): boolean {
    return field.partOf === null || field.partOf.fieldsArray[0] === field;
}

function fieldExample(field: Field, seen: readonly Type[]): unknown {
    if (field instanceof MapField) {
        return {};
    }

    const resolved = field.resolve().resolvedType;
    const one = valueExample(field, seen);

    if (!field.repeated) {
        return one;
    }

    // A list of messages shows one, so its shape can be read.
    return resolved instanceof Type ? [one] : [];
}

function valueExample(field: Field, seen: readonly Type[]): unknown {
    const resolved = field.resolvedType;

    if (resolved instanceof Type) {
        return messageExample(resolved, seen);
    }

    if (resolved instanceof Enum) {
        return enumExample(resolved);
    }

    return scalarExample(field.type);
}

function enumExample(enumeration: Enum): unknown {
    const isNull = enumeration.fullName === '.google.protobuf.NullValue';

    return isNull ? null : enumeration.valuesById[Number(Object.values(enumeration.values)[0])];
}

function scalarExample(type: string): unknown {
    return Object.hasOwn(SCALARS, type) ? SCALARS[type] : 0;
}
