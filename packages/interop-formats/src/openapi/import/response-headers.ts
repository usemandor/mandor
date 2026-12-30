import { asRecord, followedSchemaText, recordAt, textAt } from '@mandor/interop-core';
import type { ResponseHeader } from '@mandor/schema';
import { CONTENT_TYPE, SET_COOKIE } from '../export/response-headers.js';
import { AS_FOLLOWED, lineSchema, type Written } from './as-written.js';
import { exampleText } from './example-text.js';

const PLAIN_TEXT = JSON.stringify({ type: 'string' });

/** The names the headers of a response file their values under, each once. */
export function headerLabels(response: Record<string, unknown>): string[] {
    return [
        ...new Set(
            headersOf(response).flatMap(([, header]) => Object.keys(recordAt(header, 'examples'))),
        ),
    ];
}

/**
 * The headers of one answer of a response: what the document shows under its name, else what it
 * shows for all of them. One the document declares with no value at all is named with none; one
 * that shows values only for other answers is none of this one. Each says what the document
 * says of the header: its words and its schema.
 */
export function headersShown(
    response: Record<string, unknown>,
    label: string,
    written: Written = AS_FOLLOWED,
): ResponseHeader[] | undefined {
    const shown = headersOf(response).flatMap(([name, header]) => {
        const said = saidOf(name, header, written);

        return linesOf(name, valueOf(header, label)).map((line) => ({ ...line, ...said }));
    });

    return shown.length > 0 ? shown : undefined;
}

/** A header is text on the wire: a schema that says no more than that says nothing. */
function beyondText(schema: string | undefined): string | undefined {
    return schema === undefined || JSON.stringify(JSON.parse(schema)) === PLAIN_TEXT
        ? undefined
        : schema;
}

/** What the document says of a header, whatever the answer. */
function saidOf(
    name: string,
    header: Record<string, unknown>,
    written: Written,
): Pick<ResponseHeader, 'description' | 'schema'> {
    const description = textAt(header, 'description');
    const schema = beyondText(
        written.header(name) ??
            followedSchemaText(lineSchema(name, header['schema']), written.root, 2),
    );

    return {
        ...(description !== undefined && { description }),
        ...(schema !== undefined && { schema }),
    };
}

/** What a header shows under a name; empty for one that shows nothing under any. */
function valueOf(header: Record<string, unknown>, label: string): unknown {
    const named = recordAt(header, 'examples');
    const shown = asRecord(named[label])['value'] ?? header['example'];

    return shown === undefined && Object.keys(named).length === 0 ? '' : shown;
}

/** The lines a shown value is: one, except for the cookies a response sets, one each. */
function linesOf(name: string, value: unknown): ResponseHeader[] {
    if (value === undefined) {
        return [];
    }

    if (!Array.isArray(value)) {
        return [{ name, value: exampleText(value) }];
    }

    const items = value.map((item) => exampleText(item));

    return name.toLowerCase() === SET_COOKIE
        ? items.map((item) => ({ name, value: item }))
        : [{ name, value: items.join(', ') }];
}

function headersOf(response: Record<string, unknown>): [string, Record<string, unknown>][] {
    return Object.entries(recordAt(response, 'headers'))
        .filter(([name]) => name.toLowerCase() !== CONTENT_TYPE)
        .map(([name, header]) => [name, asRecord(header)]);
}
