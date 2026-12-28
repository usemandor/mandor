import {
    definedOnly,
    distinct,
    fingerprintOf,
    optionalField,
    readablePathParams,
    type ImportResource,
} from '@mandor/interop-core';
import { type HttpSend, literalEscapes, requestItemBody, type RequestLine } from '@mandor/schema';

import type { InsomniaRequest, InsomniaRow } from '../document/insomnia-tree.js';
import { outsideCode } from '../outside-code.js';
import { spellPlus } from '../spell-plus.js';
import { authOf } from './auth-of.js';
import { requestBodyOf } from './body-of.js';
import { originOf } from './origin-of.js';
import { requestSettingsOf } from './request-settings-of.js';
import { scriptsOf } from './scripts-of.js';
import { withTemplates } from './template-of.js';

/** The rows of a table as lines, each with what it says of itself when it says anything. */
export function linesOf(rows: readonly InsomniaRow[]): RequestLine[] {
    return rows.map((row) => ({
        key: row.name,
        value: row.value,
        enabled: !row.disabled,
        ...optionalField('description', row.description),
    }));
}

/** The query rows, their `+` written as Insomnia sends it. */
export function queryLinesOf(rows: readonly InsomniaRow[]): RequestLine[] {
    return rows.flatMap((row) =>
        linesOf([row]).map((line) => ({
            ...line,
            key: spellPlus(line.key, '%2B'),
            value: spellPlus(line.value, '%2B'),
            ...(row.bare === true ? { bare: true } : {}),
        })),
    );
}

/** A `%` that starts no escape, and the mark that would end a pair when sent raw. */
const READ_APART = /%(?![\da-f]{2})|&/giu;

/** In a name, the `=` that would end it as well. */
const READ_APART_IN_NAME = /%(?![\da-f]{2})|[&=]/giu;

/** In a path value, what would end the segment or the path. */
const READ_APART_IN_PATH = /%(?![\da-f]{2})|[/?]/giu;

function escaped(text: string, marks: RegExp): string {
    return outsideCode(text, (literal) => literal.replace(marks, encodeURIComponent));
}

/**
 * The path rows as Mandor has to hold them. Insomnia encodes a path value whole, an escape
 * written in it too, with encoding off as well.
 */
function pathLinesOf(lines: readonly RequestLine[], encodeUrl: boolean): RequestLine[] {
    return lines.map((line) => {
        const value = outsideCode(line.value, literalEscapes);

        return { ...line, value: encodeUrl ? value : escaped(value, READ_APART_IN_PATH) };
    });
}

/**
 * The rows of a request as Mandor has to hold them. Insomnia encodes its rows with encoding off
 * too, and Mandor then sends them as typed: what would be read as something else is written
 * encoded.
 */
function queryOf({ parameters, settings }: InsomniaRequest): RequestLine[] {
    const lines = queryLinesOf(parameters);

    if (settings.encodeUrl) {
        return lines;
    }

    return lines.map((line) => ({
        ...line,
        key: escaped(line.key, READ_APART_IN_NAME),
        value: escaped(line.value, READ_APART),
    }));
}

/**
 * One request of the collection as a request of the workspace: the url as the document wrote
 * it, the values of its path parameters, the query and the headers in their rows, the body, and
 * its own auth when it asks for one, its switches and its scripts. What Insomnia kept that no
 * field claims is said. A script is someone's code: its text enters untouched.
 */
export function requestResourceOf(
    request: InsomniaRequest,
    sourceId: string,
    route: string,
): ImportResource {
    const body = requestBodyOf(request.body);
    const auth = authOf(request.authentication, 'request');
    const switches = requestSettingsOf(request.settings);
    const scripts = scriptsOf(request.scripts);
    const path = readablePathParams(request.url, request.pathParameters);
    const item: HttpSend = {
        name: request.name,
        method: request.method.toUpperCase(),
        url: path.url,
        query: queryOf(request),
        headers: linesOf(request.headers),
        pathParams: pathLinesOf(path.pathParams, request.settings.encodeUrl),
        body: body.body,
        examples: [],
        settings: switches.settings,
        description: request.description === '' ? undefined : request.description,
        auth: auth.auth,
    };
    const mapped = withTemplates(definedOnly({ ...requestItemBody(item), auth: auth.auth }));
    const fields = { ...mapped.value, ...(scripts === undefined ? {} : { scripts }) };

    return {
        place: 'item',
        itemKind: 'request',
        route,
        name: request.name,
        fields,
        origin: originOf(sourceId, fingerprintOf({ name: request.name, ...fields })),
        degradations: distinct([
            ...auth.degradations,
            ...body.degradations,
            ...switches.degradations,
            ...mapped.notes,
        ]),
    };
}
