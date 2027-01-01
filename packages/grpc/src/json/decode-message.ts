import { type Field, MapField, type Root, Type, util } from 'protobufjs';
import protojson from 'protobufjs/ext/protojson.js';

import { defaultOf } from './default-of.js';
import { jsonKey } from './field-keys.js';
import { fieldPresence } from './field-presence.js';
import { ANY, isSpecialJson } from './well-known.js';

export type DecodeOptions = {
    /** Writes the fields that hold their default too. On unless the person turns it off. */
    includeDefaults?: boolean | undefined;
};

/** Wire bytes to the JSON value of the proto3 mapping. Throws when they are not the message. */
export function decodeMessage(
    type: Type,
    bytes: Uint8Array,
    { includeDefaults = true }: DecodeOptions = {},
): unknown {
    return writeMessage({ includeDefaults }, type, type.decode(bytes));
}

/**
 * Walked here and not left to the library, which has no way to write the defaults and refuses a
 * whole message for one `Any` of a type the contract does not have.
 */
function writeMessage(options: DecodeOptions, type: Type, message: object): unknown {
    if (type.fullName === ANY) {
        return writeAny(options, type, message);
    }

    if (isSpecialJson(type.fullName)) {
        return protojson.toJson(type, message);
    }

    const values = new Map<string, unknown>(Object.entries(message));
    const members = type.fieldsArray.flatMap((field) =>
        writeField(options, type, field, values.get(field.name)),
    );

    return Object.fromEntries(members);
}

function writeField(
    options: DecodeOptions,
    owner: Type,
    field: Field,
    value: unknown,
): [string, unknown][] {
    const inner = field.resolve().resolvedType;

    // Unset: no own property, or the `null` a decoded message keeps for it.
    if (value === undefined || value === null) {
        return writeAbsent(options, field);
    }

    if (inner instanceof Type) {
        return writeNested(options, inner, field, value);
    }

    const written = Object.entries(protojson.toJson(owner, { [field.name]: value }) as object);

    return written.length > 0 ? written : writeAbsent(options, field);
}

function writeAbsent(options: DecodeOptions, field: Field): [string, unknown][] {
    const written = options.includeDefaults === true && !fieldPresence(field);

    return written ? [[jsonKey(field), defaultOf(field)]] : [];
}

function writeNested(
    options: DecodeOptions,
    inner: Type,
    field: Field,
    value: unknown,
): [string, unknown][] {
    if (field instanceof MapField) {
        const entries = Object.entries(value as Record<string, object>).map(([key, item]) => [
            mapKey(field.keyType, key),
            writeMessage(options, inner, item),
        ]);

        return entries.length === 0
            ? writeAbsent(options, field)
            : [[jsonKey(field), Object.fromEntries(entries)]];
    }

    if (field.repeated) {
        const items = (value as object[]).map((item) => writeMessage(options, inner, item));

        return items.length === 0 ? writeAbsent(options, field) : [[jsonKey(field), items]];
    }

    return [[jsonKey(field), writeMessage(options, inner, value as object)]];
}

/** A 64 bit map key is kept as its bits; JSON wants its digits. */
function mapKey(type: string, key: string): string {
    if (!type.endsWith('64')) {
        return key;
    }

    const unsigned = type === 'uint64' || type === 'fixed64';

    return (util.longFromKey(key, unsigned) as { toString: () => string }).toString();
}

/**
 * The JSON of an `Any` opened with the types of this root, `undefined` when it has none for it.
 */
export function openAny(
    root: Root,
    url: string,
    bytes: Uint8Array,
    options: DecodeOptions = { includeDefaults: true },
): object | undefined {
    const inner = url === '' ? null : root.lookup(url.slice(url.lastIndexOf('/') + 1));

    if (!(inner instanceof Type)) {
        return undefined;
    }

    const json = writeMessage(options, inner, inner.decode(bytes));

    return isSpecialJson(inner.fullName)
        ? { '@type': url, value: json }
        : { '@type': url, ...(json as object) };
}

function writeAny(options: DecodeOptions, any: Type, message: object): unknown {
    const values = new Map<string, unknown>(Object.entries(message));
    // The names differ by where the contract came from: a `.proto` or a descriptor.
    const url = (values.get('typeUrl') ?? values.get('type_url') ?? '') as string;
    const bytes = (values.get('value') ?? new Uint8Array()) as Uint8Array;

    if (url === '' && bytes.length === 0) {
        return {};
    }

    const raw = { '@type': url, value: util.base64.encode(bytes, 0, bytes.length) };

    return openAny(any.root, url, bytes, options) ?? raw;
}
