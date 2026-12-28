import type { RequestLine } from '@mandor/schema';

import type { KeyValueLine } from './key-value-line.js';

/** The request lines as the table draws them: what the line was, plus what the columns add. */
export function keyValueLinesOf(lines: readonly RequestLine[]): KeyValueLine[] {
    return lines.map((line, index) => ({
        description: line.description,
        disabled: !line.enabled,
        id: String(index),
        meta: line.meta,
        name: line.key,
        value: line.value,
        ...contractOf(line),
    }));
}

/** What a document gave a row besides its pair, when it gave anything. */
function contractOf({ required, schema }: RequestLine): Pick<RequestLine, 'required' | 'schema'> {
    return {
        ...(required === undefined ? {} : { required }),
        ...(schema === undefined ? {} : { schema }),
    };
}

/**
 * The lines an editor leaves, back into request lines. A line half typed stays — it is what
 * the user sees while writing it — and the file only receives the named ones, which is what
 * the writer drops on its way out. Whatever a line carries that its editor does not draw — the
 * contract a document gave it, `schema` and `required`, and the words and type a plain list
 * leaves out — it keeps: from the line when the line speaks of it, which is what a line brought
 * back from outside the table needs, and else from the row found by the identity it was drawn
 * under; the id travels with the row through a drag. What a line says is nothing, like a type
 * cleared in the table or a contract left behind by a rename, leaves it.
 *
 * A name with no value and no `=` stays so until a value is written. `bareWhenNew` is for a table
 * of the query: a row it makes with no value goes out as its name alone.
 */
export function requestLinesOf(
    lines: readonly KeyValueLine[],
    previous: readonly RequestLine[],
    { bareWhenNew = false }: { bareWhenNew?: boolean | undefined } = {},
): RequestLine[] {
    return lines.map((line) => {
        const before = previous[Number(line.id)];
        const bare = line.value === '' && (before === undefined ? bareWhenNew : before.bare);

        return {
            ...plainOf(before),
            ...carriedOf(line, before),
            ...(line.description === undefined ? {} : { description: line.description }),
            ...(bare === true ? { bare } : {}),
            enabled: !line.disabled,
            key: line.name,
            value: line.value,
        };
    });
}

/** The type and the contract of a line: what it says of each, or what its row held when it is silent. */
function carriedOf(
    line: KeyValueLine,
    before: RequestLine | undefined,
): Pick<RequestLine, 'meta' | 'required' | 'schema'> {
    const meta = Object.hasOwn(line, 'meta') ? line.meta : before?.meta;
    const required = Object.hasOwn(line, 'required') ? line.required : before?.required;
    const schema = Object.hasOwn(line, 'schema') ? line.schema : before?.schema;

    return {
        ...(meta === undefined ? {} : { meta }),
        ...(required === undefined ? {} : { required }),
        ...(schema === undefined ? {} : { schema }),
    };
}

/** A request line without what `carriedOf` decides on. */
function plainOf(line: RequestLine | undefined): Partial<RequestLine> {
    const rest: Partial<RequestLine> = { ...line };

    delete rest.bare;
    delete rest.meta;
    delete rest.required;
    delete rest.schema;

    return rest;
}
