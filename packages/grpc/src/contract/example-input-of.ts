import { Enum, type Field, MapField, Type } from 'protobufjs';

import { jsonKey } from '../json/field-keys.js';
import { isWrapper } from '../json/well-known.js';

/** How deep an example goes before leaving a message empty. */
const MAX_DEPTH = 6;

/** How many messages one example writes out: wide contracts multiply at every level. */
const MAX_MESSAGES = 500;

type Walk = {
    /** The messages on the way down to this one. */
    seen: readonly Type[];
    budget: { left: number };
};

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
    return messageExample(type, { seen: [], budget: { left: MAX_MESSAGES } });
}

function messageExample(type: Type, walk: Walk): unknown {
    if (Object.hasOwn(WELL_KNOWN, type.fullName)) {
        return WELL_KNOWN[type.fullName];
    }

    if (isWrapper(type.fullName)) {
        return scalarExample(String(type.fieldsById[1]?.type));
    }

    if (isTooFar(type, walk)) {
        return {};
    }

    walk.budget.left -= 1;

    const inner = { seen: [...walk.seen, type], budget: walk.budget };
    const fields = type.fieldsArray.filter(isFirstOfItsOneof);

    return Object.fromEntries(fields.map((field) => [jsonKey(field), fieldExample(field, inner)]));
}

function isTooFar(type: Type, { seen, budget }: Walk): boolean {
    return seen.includes(type) || seen.length >= MAX_DEPTH || budget.left <= 0;
}

/** A oneof takes one member: naming two would not be sendable. */
function isFirstOfItsOneof(field: Field): boolean {
    return field.partOf === null || field.partOf.fieldsArray[0] === field;
}

function fieldExample(field: Field, walk: Walk): unknown {
    if (field instanceof MapField) {
        return {};
    }

    const resolved = field.resolve().resolvedType;
    const one = valueExample(field, walk);

    if (!field.repeated) {
        return one;
    }

    // A list of messages shows one, so its shape can be read.
    return resolved instanceof Type ? [one] : [];
}

function valueExample(field: Field, walk: Walk): unknown {
    const resolved = field.resolvedType;

    if (resolved instanceof Type) {
        return messageExample(resolved, walk);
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
