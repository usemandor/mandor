import { asRecord, recordAt } from '../document/node-access.js';
import { CONTENT_TYPE, SET_COOKIE } from '../export/response-headers.js';
import { exampleText } from './example-text.js';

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
 * shows for all of them. A header that shows no value is none of an example.
 */
export function headersShown(
    response: Record<string, unknown>,
    label: string,
): [string, string][] | undefined {
    const shown = headersOf(response).flatMap(([name, header]) =>
        linesOf(name, asRecord(recordAt(header, 'examples')[label])['value'] ?? header['example']),
    );

    return shown.length > 0 ? shown : undefined;
}

/** The lines a shown value is: one, except for the cookies a response sets, one each. */
function linesOf(name: string, value: unknown): [string, string][] {
    if (value === undefined) {
        return [];
    }

    if (!Array.isArray(value)) {
        return [[name, exampleText(value)]];
    }

    const items = value.map((item) => exampleText(item));

    return name.toLowerCase() === SET_COOKIE
        ? items.map((item) => [name, item])
        : [[name, items.join(', ')]];
}

function headersOf(response: Record<string, unknown>): [string, Record<string, unknown>][] {
    return Object.entries(recordAt(response, 'headers'))
        .filter(([name]) => name.toLowerCase() !== CONTENT_TYPE)
        .map(([name, header]) => [name, asRecord(header)]);
}
