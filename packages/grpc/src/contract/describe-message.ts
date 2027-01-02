import { Enum, type Field, MapField, type Type } from 'protobufjs';

import { jsonKey } from '../json/field-keys.js';
import { fieldPresence } from '../json/field-presence.js';

import type { FieldSummary, MessageSummary } from './contract.js';

/** The fields of a message, as the person needs them to write one. */
export function describeMessage(type: Type): MessageSummary {
    return {
        name: type.fullName.slice(1),
        comment: type.comment ?? null,
        fields: type.fieldsArray.map(describeField),
    };
}

function describeField(field: Field): FieldSummary {
    const resolved = field.resolve().resolvedType;

    const name = jsonKey(field);

    return {
        name,
        // The other spelling it is taken by; an extension has none.
        protoName: field.declaringField === null ? field.protoName : name,
        type: resolved === null ? field.type : resolved.fullName.slice(1),
        repeated: field.repeated,
        mapKey: field instanceof MapField ? field.keyType : null,
        oneof: oneofOf(field),
        required: field.required,
        presence: fieldPresence(field),
        values: resolved instanceof Enum ? Object.keys(resolved.values) : null,
        comment: field.comment,
    };
}

/** The oneof the person declared; a proto3 `optional` is one only on the wire. */
function oneofOf(field: Field): string | null {
    const declared = field.partOf !== null && field.options?.['proto3_optional'] !== true;

    return declared ? String(field.partOf?.name) : null;
}
