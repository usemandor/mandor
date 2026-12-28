import type { KeyValueMeta } from '@mandor/schema';

import { exactJsonText } from '../format/exact-json-text.js';
import { type ExactNumber, isExactNumber, longNumberOf } from '../format/exact-number.js';

type ValueType = NonNullable<KeyValueMeta['type']>;

/** A whole number as JSON writes one. */
const INTEGER = /^-?\d+$/u;

/** A typed value reads as the type of its row; one that does not read stays as it was written. */
const READ: Readonly<Record<ValueType, (text: string) => unknown>> = {
    boolean: (text) => (text === 'true' || text === 'false' ? text === 'true' : text),
    integer: (text) => {
        const long = INTEGER.test(text) ? longNumberOf(text) : undefined;

        return long ?? numberOf(text, Number.isInteger);
    },
    number: (text) => longNumberOf(text) ?? numberOf(text, Number.isFinite),
    string: (text) => text,
};

/** The number a text says, when a double holds it and it is one of the type; else the text. */
function numberOf(text: string, isOfType: (value: number) => boolean): number | string {
    return isOfType(Number(text)) && isExactNumber(text) ? Number(text) : text;
}

/** How a type says a bound: by the value of a number, by the length of a text. */
type BoundNames = {
    keys: readonly [string, string];
    /** The keys that exclude the number they hold; a type without them steps past it instead. */
    exclusive?: readonly [string, string];
    reads: (value: number) => boolean;
};

const NUMBER: BoundNames = {
    keys: ['minimum', 'maximum'],
    exclusive: ['exclusiveMinimum', 'exclusiveMaximum'],
    reads: Number.isFinite,
};

const BOUNDS: Readonly<Partial<Record<ValueType, BoundNames>>> = {
    integer: NUMBER,
    number: NUMBER,
    string: {
        keys: ['minLength', 'maxLength'],
        reads: (value) => Number.isSafeInteger(value) && value >= 0,
    },
};

/** For the lower bound and the upper one: the mark that makes it strict, and which way is inward. */
const SIDES = [
    { index: 0, strict: '>', inward: 1 },
    { index: 1, strict: '<', inward: -1 },
] as const;

/**
 * The JSON Schema of a row: the one written beside it, or what its details promise. The written
 * one travels only when it is JSON: anything else the writer could not read back.
 */
export function declaredSchemaOf(row: {
    schema?: string | undefined;
    meta?: KeyValueMeta | undefined;
}): string | undefined {
    return readableSchema(row.schema) ?? schemaOfMeta(row.meta);
}

function readableSchema(schema = ''): string | undefined {
    try {
        JSON.parse(schema);

        return schema;
    } catch {
        return undefined;
    }
}

/**
 * The JSON Schema a row promises through the details typed beside it: its type, default, allowed
 * values, bounds and whether it is deprecated. None when the row promises none of them.
 */
export function schemaOfMeta(meta: KeyValueMeta | undefined): string | undefined {
    if (meta === undefined) {
        return undefined;
    }

    const schema = {
        ...(meta.type === undefined ? {} : { type: meta.type }),
        ...valuesOf(meta),
        ...boundsOf(meta),
        ...(meta.deprecated === true ? { deprecated: true } : {}),
    };

    return Object.keys(schema).length === 0 ? undefined : exactJsonText(schema);
}

/** The default and the allowed values, each read as the type of the row. */
function valuesOf({ type, default: fallback = '', enumValues = '' }: KeyValueMeta) {
    const read = READ[type ?? 'string'];
    const allowed = enumValues
        .split(',')
        .map((value) => value.trim())
        .filter((value) => value !== '');

    return {
        ...(fallback === '' ? {} : { default: read(fallback) }),
        ...(allowed.length === 0 ? {} : { enum: allowed.map(read) }),
    };
}

function boundsOf({ type, min, max }: KeyValueMeta): Record<string, number | ExactNumber> {
    const names = type === undefined ? undefined : BOUNDS[type];

    if (names === undefined) {
        return {};
    }

    const said = SIDES.map((side) => boundOf(names, side, [min, max][side.index]));

    return Object.fromEntries(said.filter((each) => each !== undefined));
}

/** A bound as a person types it, `5`, `>=5` or `>5`; none when it names no number of the type. */
function boundOf(
    names: BoundNames,
    { index, strict, inward }: (typeof SIDES)[number],
    text = '',
): [string, number | ExactNumber] | undefined {
    const [, mark = '', bare = ''] = /^([<>]=?)?\s*(.*)$/su.exec(text.trim()) ?? [];
    const { key, step } = keyOf(names, index, mark === strict ? inward : 0);
    const value = Number(bare) + step;
    // A bound that steps inward is computed; any other is the number typed, every digit of it.
    const long = step === 0 ? longNumberOf(bare) : undefined;

    if (long !== undefined) {
        return [key, long];
    }

    return bare === '' || !names.reads(value) ? undefined : [key, value];
}

/** The key a bound goes under, and how far inward it moves when its type cannot exclude it. */
function keyOf(names: BoundNames, index: 0 | 1, inward: number): { key: string; step: number } {
    const exclusive = inward === 0 ? undefined : names.exclusive?.[index];

    return exclusive === undefined
        ? { key: names.keys[index], step: inward }
        : { key: exclusive, step: 0 };
}
