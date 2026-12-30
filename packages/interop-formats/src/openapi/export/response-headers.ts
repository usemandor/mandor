import {
    asRecord,
    asWritten,
    exactJsonText,
    isTransmissionHeader,
    parsedSchema,
    recordAt,
    type Hoisted,
    type InteropResponseExample,
} from '@mandor/interop-core';
import type { ResponseHeader } from '@mandor/schema';

import { readSchema, typedExample } from './example-value.js';

/** An example of a response with the name the document files its values under. */
export type LabelledResponse = { response: InteropResponseExample; label: string };

/** The header OpenAPI ignores in a response: the media type of its content says it. */
export const CONTENT_TYPE = 'content-type';

/** The one header whose lines a comma cannot put together: each is told apart, as a list. */
export const SET_COOKIE = 'set-cookie';

/** A header is text on the wire, which is all an example shows of one. */
const TEXT = { type: 'string' };

/** One header of one answer, under the name of its example. */
type Carried = ResponseHeader & { label: string };

/**
 * A header the answers of one code carry: its name as first written, the first words and schema
 * any of them gives it, and the lines of each.
 */
type Header = {
    name: string;
    description?: string | undefined;
    schema?: string | undefined;
    lines: Map<string, string[]>;
};

/**
 * The headers the answers of one code carry, all of them together: a header is one whatever its
 * case. None for answers that name no header but their type and those of the transmission.
 */
export function headersOfResponse(
    labelled: readonly LabelledResponse[],
    hoisted: Hoisted = asWritten,
): Record<string, unknown> | undefined {
    const headers = new Map<string, Header>();

    for (const { name, value, label, description, schema } of carriedBy(labelled)) {
        const header = headers.get(name.toLowerCase()) ?? {
            name,
            lines: new Map<string, string[]>(),
        };

        header.description = firstSaid(header.description, description);
        header.schema = firstSaid(header.schema, schema);
        header.lines.set(label, [...(header.lines.get(label) ?? []), value]);
        headers.set(name.toLowerCase(), header);
    }

    if (headers.size === 0) {
        return undefined;
    }

    return Object.fromEntries(
        [...headers.values()].map((header) => [
            header.name,
            headerOf(header, labelled.length, hoisted),
        ]),
    );
}

/** The first of two that says anything. */
function firstSaid(one: string | undefined, other: string | undefined): string | undefined {
    return one === undefined || one === '' ? other : one;
}

function carriedBy(labelled: readonly LabelledResponse[]): Carried[] {
    return labelled.flatMap(({ response, label }) =>
        (response.headers ?? [])
            .filter(({ name }) => isContract(name))
            .map((header) => ({ ...header, label })),
    );
}

function isContract(name: string): boolean {
    return name !== '' && name.toLowerCase() !== CONTENT_TYPE && !isTransmissionHeader(name);
}

/**
 * What one answer shows of a header: the cookies line by line, a header declared as a list as
 * the list its line says, anything else as one line.
 */
function shownOf(
    said: readonly string[],
    listed: boolean,
    read: Record<string, unknown> | undefined,
): unknown {
    if (listed) {
        return said.map((value) => typedExample(value, read));
    }

    const line = said.join(', ');

    return [read?.['type']].flat().includes('array')
        ? line.split(', ').map((value) => typedExample(value, recordAt(asRecord(read), 'items')))
        : typedExample(line, read);
}

/** The words and the schema of a header; one nobody gave a schema is the text it travels as. */
function declaredOf(
    { name, description, schema }: Header,
    hoisted: Hoisted,
): { description?: string; schema: unknown } {
    const parsed = parsedSchema(schema);
    const line = parsed === undefined ? TEXT : hoisted(parsed);
    const listed = name.toLowerCase() === SET_COOKIE;

    return {
        ...(description !== undefined && { description }),
        schema: listed ? { type: 'array', items: line } : line,
    };
}

/**
 * What every answer says alike is told once; anything else, under the answer that said it. A
 * header with no value in any answer is declared, and shows none.
 */
function headerOf(header: Header, answers: number, hoisted: Hoisted): Record<string, unknown> {
    const listed = header.name.toLowerCase() === SET_COOKIE;
    const declared = declaredOf(header, hoisted);
    const read = readSchema(header.schema, hoisted);
    const values = new Map(
        [...header.lines]
            .filter(([, said]) => said.some((value) => value !== ''))
            .map(([label, said]) => [label, shownOf(said, listed, read)]),
    );

    if (values.size === 0) {
        return declared;
    }

    const [first, ...others] = new Map(
        [...values.values()].map((value) => [exactJsonText(value), value]),
    ).values();

    if (values.size === answers && others.length === 0) {
        return { ...declared, example: first };
    }

    return {
        ...declared,
        examples: Object.fromEntries([...values].map(([label, value]) => [label, { value }])),
    };
}
