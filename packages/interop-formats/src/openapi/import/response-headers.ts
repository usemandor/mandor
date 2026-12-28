import { asRecord, recordAt } from '@mandor/interop-core';
import type { ResponseHeader } from '@mandor/schema';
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
 * shows for all of them. One the document declares with no value at all is named with none; one
 * that shows values only for other answers is none of this one.
 */
export function headersShown(
    response: Record<string, unknown>,
    label: string,
): ResponseHeader[] | undefined {
    const shown = headersOf(response).flatMap(([name, header]) =>
        linesOf(name, valueOf(header, label)),
    );

    return shown.length > 0 ? shown : undefined;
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
