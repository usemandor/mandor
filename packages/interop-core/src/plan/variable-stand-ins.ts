import { exactJsonOf } from '../format/exact-json.js';
import { exactJsonText } from '../format/exact-json-text.js';
import { isRecord } from '../ir/is-record.js';
import { asRecord } from '../json-schema/node-access.js';
import { canonical } from '../json-schema/schema-components.js';
import { schemaExample, withSchemaExamples } from '../workspace/schema-example.js';
import { holdsVariable, listOf } from '../workspace/variable-schema.js';

/**
 * What a document that cannot say `{{name}}` writes where a value keeps one: nothing, or the
 * example of its schema. Each function here gives back the held value where the document says
 * only that, and what the document says everywhere else.
 */

export type Schema = Record<string, unknown>;

export type Row = Readonly<Record<string, unknown>>;

function writtenText(value: unknown): string {
    if (typeof value === 'string') {
        return value;
    }

    return value === undefined ? '' : exactJsonText(value);
}

function shownOf(value: unknown, schema: Schema | undefined): unknown {
    return schema === undefined ? value : withSchemaExamples(value, schema);
}

/** The texts a row may bring when the document says nothing of its own there. */
function standInsOf(held: unknown, schema: Schema | undefined): Set<string> {
    const read = schema ?? {};
    const said = [
        shownOf(held, schema),
        schemaExample(held, read)?.value,
        read['default'],
        listOf(read['enum'])[0],
    ];

    return new Set(['', ...said.map(writtenText)]);
}

function keyOfRow(row: Row): string {
    return String(row['key']);
}

/** The rows of one name as the person has them, when all the document brings for it stands in. */
function heldUnder(
    held: readonly Row[],
    brought: readonly Row[],
    schemaOf: (row: Row) => Schema | undefined,
): readonly Row[] | undefined {
    const [first] = held;

    if (first === undefined || !held.some((row) => holdsVariable(row['value']))) {
        return undefined;
    }

    const standIns = brought.every((row, index) => {
        const mine = held[index] ?? first;

        return standInsOf(mine['value'], schemaOf(row)).has(writtenText(row['value']));
    });

    return standIns
        ? held.map((mine, index) => ({ ...(brought[index] ?? brought[0]), value: mine['value'] }))
        : undefined;
}

/** The rows the document brings, with the values it could not say as the person has them. */
export function rowsKeepingVariables(
    held: readonly Row[],
    brought: readonly Row[],
    schemaOf: (row: Row) => Schema | undefined,
): readonly Row[] {
    const mine = Map.groupBy(held, keyOfRow);
    const kept = new Map(
        [...Map.groupBy(brought, keyOfRow)].flatMap(([key, rows]) => {
            const under = heldUnder(mine.get(key) ?? [], rows, schemaOf);

            return under === undefined ? [] : [[key, under] as const];
        }),
    );
    const written = new Set<string>();

    return brought.flatMap((row) => {
        const key = keyOfRow(row);
        const rows = kept.get(key);

        if (rows === undefined) {
            return [row];
        }

        if (written.has(key)) {
            return [];
        }

        written.add(key);

        return rows;
    });
}

function keptFields(held: unknown, brought: Record<string, unknown>, shown: unknown) {
    const [mine, filled] = [asRecord(held), asRecord(shown)];

    return Object.fromEntries(
        Object.entries(brought).map(([key, value]) => [
            key,
            Object.hasOwn(mine, key) ? keptValue(mine[key], value, filled[key]) : value,
        ]),
    );
}

/** Field by field and item by item: each keeps what only stands in for it. */
function keptValue(held: unknown, brought: unknown, shown: unknown): unknown {
    if (!holdsVariable(held)) {
        return brought;
    }

    if (canonical(brought) === canonical(shown)) {
        return held;
    }

    if (Array.isArray(held) && Array.isArray(brought) && held.length === brought.length) {
        return brought.map((item, index) => keptValue(held[index], item, listOf(shown)[index]));
    }

    return isRecord(held) && isRecord(brought) ? keptFields(held, brought, shown) : brought;
}

/** The text of a body or of an answer, its variables kept where the document only stands in. */
export function textKeepingVariables(
    held: string,
    brought: string,
    schema: Schema | undefined,
): string {
    if (!holdsVariable(held)) {
        return brought;
    }

    const mine = exactJsonOf(held) ?? held;
    const theirs = exactJsonOf(brought) ?? brought;
    const merged = keptValue(mine, theirs, shownOf(mine, schema));

    if (canonical(merged) === canonical(mine)) {
        return held;
    }

    return canonical(merged) === canonical(theirs) ? brought : exactJsonText(merged, '  ');
}
