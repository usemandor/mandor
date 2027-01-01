import { type Field, MapField, Type } from 'protobufjs';

import { coerceScalar } from './coerce-scalar.js';
import { inputKeys, jsonKey } from './field-keys.js';
import { judge } from './judge.js';
import { MessageError } from './message-error.js';
import { normaliseAny } from './normalise-any.js';
import { plainNumbers } from './plain-numbers.js';
import { requireObject } from './require-object.js';
import { ANY, isSpecialJson } from './well-known.js';

/** The library gives up at this depth too. */
const MAX_DEPTH = 100;

const DYNAMIC = new Set([
    '.google.protobuf.Struct',
    '.google.protobuf.Value',
    '.google.protobuf.ListValue',
]);

/**
 * Walks the input along the message, so whatever does not fit is named by its path, and returns
 * what the library can read without losing a digit or a member.
 */
export function normaliseMessage(type: Type, value: unknown, path: readonly string[]): unknown {
    if (path.length > MAX_DEPTH) {
        throw new MessageError(path, 'is nested too deeply');
    }

    if (isSpecialJson(type.fullName)) {
        return normaliseSpecial(type, value, path);
    }

    return normaliseFields(type, requireObject(value, path), path);
}

function normaliseSpecial(type: Type, value: unknown, path: readonly string[]): unknown {
    if (type.fullName === ANY) {
        return normaliseAny(type, value, path, normaliseMessage);
    }

    const scalar = type.fieldsById[1]?.type;
    const plain = DYNAMIC.has(type.fullName)
        ? plainNumbers(value)
        : coerceScalar(String(scalar), value, path);

    judge(type, plain, path);

    return plain;
}

function normaliseFields(
    type: Type,
    object: Record<string, unknown>,
    path: readonly string[],
): Record<string, unknown> {
    const index = indexOf(type);
    const named = new Set<Field>();
    const oneofs = new Map<string, string>();
    const entries = Object.entries(object).map(([key, item]) => {
        const at = [...path, `.${key}`];
        const field = index.get(key);

        if (field === undefined) {
            throw new MessageError(at, `is not a field of ${type.fullName.slice(1)}`);
        }

        if (named.has(field)) {
            throw new MessageError(at, 'names a field that another key already set');
        }

        named.add(field);

        // A `null` leaves the field unset, except where the library reads it as a value.
        if (item === null) {
            return [key, item];
        }

        claimOneof(oneofs, field, key, at);

        return [key, normaliseField(type, field, item, at)];
    });

    const written = Object.fromEntries(entries) as Record<string, unknown>;

    requireFields(type, written, path);

    return written;
}

function indexOf(type: Type): Map<string, Field> {
    return new Map(
        type.fieldsArray.flatMap((field) => inputKeys(field.resolve()).map((key) => [key, field])),
    );
}

function claimOneof(
    oneofs: Map<string, string>,
    field: Field,
    key: string,
    at: readonly string[],
): void {
    if (field.partOf === null) {
        return;
    }

    const other = oneofs.get(field.partOf.name);

    if (other !== undefined) {
        const reason = `cannot be set with "${other}": both are oneof ${field.partOf.name}`;

        throw new MessageError(at, reason);
    }

    oneofs.set(field.partOf.name, key);
}

/** The library does not check `required`, and a server would reject the message. */
function requireFields(
    type: Type,
    written: Record<string, unknown>,
    path: readonly string[],
): void {
    const missing = type.fieldsArray.find(
        (field) => field.required && inputKeys(field).every((key) => !isWritten(written, key)),
    );

    if (missing !== undefined) {
        throw new MessageError([...path, `.${jsonKey(missing)}`], 'is required');
    }
}

/** Own members only: a field may be called `toString`. */
function isWritten(written: Record<string, unknown>, key: string): boolean {
    return Object.hasOwn(written, key) && written[key] !== null;
}

function normaliseField(
    owner: Type,
    field: Field,
    value: unknown,
    path: readonly string[],
): unknown {
    if (field instanceof MapField) {
        return normaliseMap(owner, field, value, path);
    }

    if (field.repeated) {
        return normaliseList(owner, field, value, path);
    }

    const one = normaliseOne(field, value, path);

    if (!(field.resolvedType instanceof Type)) {
        judge(owner, { [jsonKey(field)]: one }, path);
    }

    return one;
}

function normaliseMap(owner: Type, field: Field, value: unknown, path: readonly string[]): unknown {
    const entries = Object.entries(requireObject(value, path)).map(([key, item]) => {
        const at = [...path, `[${JSON.stringify(key)}]`];
        const one = normaliseOne(field, item, at);

        // Judged together: the key has rules of its own.
        judge(owner, { [jsonKey(field)]: Object.fromEntries([[key, one]]) }, at);

        return [key, one];
    });

    const map = Object.fromEntries(entries) as Record<string, unknown>;

    // Only the whole map shows two spellings of one key.
    judge(owner, { [jsonKey(field)]: map }, path);

    return map;
}

function normaliseList(
    owner: Type,
    field: Field,
    value: unknown,
    path: readonly string[],
): unknown {
    if (!Array.isArray(value)) {
        throw new MessageError(path, 'expected a list');
    }

    return value.map((item: unknown, position) => {
        const at = [...path, `[${String(position)}]`];
        const one = normaliseOne(field, item, at);

        if (!(field.resolvedType instanceof Type)) {
            judge(owner, { [jsonKey(field)]: [one] }, at);
        }

        return one;
    });
}

function normaliseOne(field: Field, value: unknown, path: readonly string[]): unknown {
    if (field.resolvedType instanceof Type) {
        return normaliseMessage(field.resolvedType, value, path);
    }

    return coerceScalar(field.type, value, path);
}
