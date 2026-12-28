import { type HttpSend, type KeyValueMeta, readQueryText } from '@mandor/schema';

import { writtenAddressOf } from '../export/written-address.js';
import type { InteropParameter } from '../ir/interop-document.js';
import { declaredSchemaOf } from './row-schema.js';

/**
 * The rows of the request as the parameters the document names, in the order the read will
 * ask them back: the path, the query of the url and of its rows, the written headers, and the cookie last — one written
 * header is many of the document's. A row half typed is not a row, and a row switched off
 * still speaks: it is an optional the person documented.
 */
export function parametersOf(
    request: HttpSend,
    pathVariables: readonly string[] = [],
): InteropParameter[] {
    const parameters: InteropParameter[] = [];
    const cookies: InteropParameter[] = [];

    for (const row of request.pathParams) {
        if (row.key === '') {
            continue;
        }

        parameters.push(parameterOf(row, 'path'));
    }

    parameters.push(...variableParametersOf(pathVariables, parameters));
    parameters.push(...urlParametersOf(request.url));

    for (const row of request.query) {
        if (row.key === '') {
            continue;
        }

        parameters.push(parameterOf(row, 'query'));
    }

    for (const row of request.headers) {
        if (row.key === '') {
            continue;
        }

        if (row.key.toLowerCase() === 'cookie') {
            cookies.push(...cookieOf(row.value));
        } else {
            parameters.push(parameterOf(row, 'header'));
        }
    }

    parameters.push(...cookies);

    return parameters;
}

/**
 * A `{{name}}` in the path is a parameter of the document like any other, or its path would name
 * one nobody declares: it takes the variable as its value, so reading it back sends the same.
 */
function variableParametersOf(
    names: readonly string[],
    declared: readonly InteropParameter[],
): InteropParameter[] {
    return names
        .filter((name) => !declared.some((each) => each.name === name))
        .map((name) => ({
            name,
            in: 'path' as const,
            required: true,
            value: `{{${name}}}`,
            schema: '{"type":"string"}',
        }));
}

/** What the url writes after its `?` goes with every request: required rows of the query. */
function urlParametersOf(url: string): InteropParameter[] {
    return writtenAddressOf(url)
        .pairs.filter(({ key }) => key !== '')
        .map(({ key, value }) =>
            parameterOf({ key: readQueryText(key), value, required: true }, 'query'),
        );
}

/** The places whose rows are required by nature, whatever the row says. */
const ALWAYS_REQUIRED: readonly InteropParameter['in'][] = ['path'];

/** A path row is required by nature; the rest say so themselves, or the document never asked. */
function parameterOf(
    row: {
        key: string;
        value: string;
        enabled?: boolean | undefined;
        explode?: boolean | undefined;
        required?: boolean | undefined;
        schema?: string | undefined;
        description?: string | undefined;
        meta?: KeyValueMeta | undefined;
    },
    place: InteropParameter['in'],
): InteropParameter {
    const schema = declaredSchemaOf(row);
    const required = row.required ?? row.meta?.required ?? false;

    return {
        name: row.key,
        in: place,
        required: ALWAYS_REQUIRED.includes(place) || required,
        value: row.value,
        ...(schema === undefined ? {} : { schema }),
        ...(row.enabled === false ? { enabled: false } : {}),
        ...(row.explode === true ? { explode: true } : {}),
        ...(row.description === undefined || row.description === ''
            ? {}
            : { description: row.description }),
    };
}

/**
 * One written cookie is many of the document's: the pairs it names are the cookie parameters
 * the read will find, none of them required, and none carrying a schema — the read never gave
 * the cookie one.
 */
function cookieOf(value: string): InteropParameter[] {
    return value
        .split(';')
        .map((pair) => pair.trim())
        .filter((pair) => pair !== '')
        .map((pair) => {
            const equals = pair.indexOf('=');
            const name = equals === -1 ? pair : pair.slice(0, equals);
            const inner = equals === -1 ? '' : pair.slice(equals + 1);

            return { name, in: 'cookie' as const, required: false, value: inner };
        });
}
