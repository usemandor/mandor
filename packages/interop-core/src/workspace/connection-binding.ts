import type { Connection, RequestLine } from '@mandor/schema';

import { exactJsonText } from '../format/exact-json-text.js';
import { exactParse } from '../format/exact-parse.js';
import { isRecord } from '../ir/is-record.js';
import { declaredSchemaOf } from './row-schema.js';

/** The connection parts a channel binding says. */
export type Bound = Pick<Connection, 'headers' | 'params'>;

/**
 * The `ws` binding of a channel: the headers and the query of the connections that offer it, as
 * the schema of an object. A binding holds one of each, so it is written only when all of them
 * send the same; what each one sends is beside its server.
 */
export function wsBindingOf(carriers: readonly Bound[]): Record<string, unknown> {
    const [first, ...others] = carriers.map(objectsOf);

    if (first === undefined || Object.keys(first).length === 0) {
        return {};
    }

    const same = others.every((each) => exactJsonText(each) === exactJsonText(first));

    return same ? { bindings: { ws: { ...first, bindingVersion: '0.1.0' } } } : {};
}

function objectsOf({ headers, params }: Bound): Record<string, unknown> {
    const sent = { headers: objectOf(headers), query: objectOf(params) };

    return Object.fromEntries(Object.entries(sent).filter(([, value]) => value !== undefined));
}

/** The rows that are sent, each a property; none, and there is nothing to say. */
function objectOf(rows: readonly RequestLine[] = []): Record<string, unknown> | undefined {
    const sent = rows.filter(({ enabled, key }) => enabled && key !== '');
    const required = sent.filter((row) => row.required === true).map(({ key }) => key);

    if (sent.length === 0) {
        return undefined;
    }

    return {
        type: 'object',
        properties: Object.fromEntries(sent.map((row) => [row.key, propertyOf(row)])),
        ...(required.length === 0 ? {} : { required }),
    };
}

function propertyOf(row: RequestLine): Record<string, unknown> {
    const declared = exactParse(declaredSchemaOf(row) ?? '{}');

    return {
        type: 'string',
        ...(isRecord(declared) ? declared : {}),
        ...(row.value === '' ? {} : { default: row.value }),
        ...(row.description === undefined ? {} : { description: row.description }),
    };
}
