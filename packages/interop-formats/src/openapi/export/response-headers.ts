import {
    exactJsonText,
    isTransmissionHeader,
    type InteropResponseExample,
} from '@mandor/interop-core';

/** An example of a response with the name the document files its values under. */
export type LabelledResponse = { response: InteropResponseExample; label: string };

/** The header OpenAPI ignores in a response: the media type of its content says it. */
export const CONTENT_TYPE = 'content-type';

/** The one header whose lines a comma cannot put together: each is told apart, as a list. */
export const SET_COOKIE = 'set-cookie';

/** A header is text on the wire, which is all an example shows of one. */
const TEXT = { type: 'string' };

const LINES = { type: 'array', items: TEXT };

/** One header of one answer: the value it carried under the name of its example. */
type Carried = { name: string; value: string; label: string };

/** A header the answers of one code carry, as first written, and the lines of each of them. */
type Header = { name: string; lines: Map<string, string[]> };

/**
 * The headers the answers of one code carry, all of them together: a header is one whatever its
 * case. None for answers that name no header but their type and those of the transmission.
 */
export function headersOfResponse(
    labelled: readonly LabelledResponse[],
): Record<string, unknown> | undefined {
    const headers = new Map<string, Header>();

    for (const { name, value, label } of carriedBy(labelled)) {
        const header = headers.get(name.toLowerCase()) ?? {
            name,
            lines: new Map<string, string[]>(),
        };

        header.lines.set(label, [...(header.lines.get(label) ?? []), value]);
        headers.set(name.toLowerCase(), header);
    }

    if (headers.size === 0) {
        return undefined;
    }

    return Object.fromEntries(
        [...headers.values()].map((header) => [header.name, headerOf(header, labelled.length)]),
    );
}

function carriedBy(labelled: readonly LabelledResponse[]): Carried[] {
    return labelled.flatMap(({ response, label }) =>
        (response.headers ?? [])
            .filter(({ name }) => isContract(name))
            .map(({ name, value }) => ({ name, value, label })),
    );
}

function isContract(name: string): boolean {
    return name !== '' && name.toLowerCase() !== CONTENT_TYPE && !isTransmissionHeader(name);
}

/**
 * What every answer says alike is told once; anything else, under the answer that said it. A
 * header with no value in any answer is declared, and shows none.
 */
function headerOf({ name, lines }: Header, answers: number): Record<string, unknown> {
    const listed = name.toLowerCase() === SET_COOKIE;
    const schema = listed ? LINES : TEXT;
    const values = new Map(
        [...lines]
            .filter(([, said]) => said.some((value) => value !== ''))
            .map(([label, said]) => [label, listed ? said : said.join(', ')]),
    );

    if (values.size === 0) {
        return { schema };
    }

    const [first, ...others] = new Map(
        [...values.values()].map((value) => [exactJsonText(value), value]),
    ).values();

    if (values.size === answers && others.length === 0) {
        return { schema, example: first };
    }

    return {
        schema,
        examples: Object.fromEntries([...values].map(([label, value]) => [label, { value }])),
    };
}
