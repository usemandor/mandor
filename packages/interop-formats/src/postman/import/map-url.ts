import { pathPlaceholdersOf, readableColonPath, type InteropParameter } from '@mandor/interop-core';

import type { PostmanUrl } from '../document/postman-collection-schema.js';
import { described } from './description-of.js';

type QueryRow = NonNullable<PostmanUrl['query']>[number];

type PathVariable = NonNullable<PostmanUrl['variable']>[number];

export type UrlParts = {
    url: string;
    parameters: InteropParameter[];
    hash?: string;
};

/**
 * The address of a request in the three parts Mandor keeps apart: the url with no query and
 * no hash, the parameters (path ones from `:name`, query ones from the rows), and the hash.
 */
export function urlOf(url: PostmanUrl | undefined): UrlParts {
    const [beforeHash, hash] = splitAt(rawUrlOf(url), '#');
    const [base, query] = splitAt(beforeHash, '?');
    const { address, variables } = readablePathOf(base, url?.variable ?? []);
    const parts: UrlParts = {
        url: address,
        parameters: [
            ...pathPlaceholdersOf(address).map((name) => pathParameter(name, variables)),
            ...queryParameters(url?.query ?? rowsOfQuery(query)),
        ],
    };

    return hash === undefined ? parts : { ...parts, hash };
}

function splitAt(text: string, mark: string): [string, string | undefined] {
    const at = text.indexOf(mark);

    return at === -1 ? [text, undefined] : [text.slice(0, at), text.slice(at + 1)];
}

function rawUrlOf(url: PostmanUrl | undefined): string {
    if (url === undefined) {
        return '';
    }

    if (url.raw !== undefined && url.raw !== null) {
        return url.raw;
    }

    const protocol = url.protocol ? `${url.protocol}://` : '';
    const port =
        url.port === undefined || url.port === null || url.port === ''
            ? ''
            : `:${String(url.port)}`;
    const path = listOf(url.path).join('/');

    return `${protocol}${listOf(url.host).join('.')}${port}${path === '' ? '' : `/${path}`}`;
}

function listOf(value: string | string[] | null | undefined): string[] {
    if (value === undefined || value === null) {
        return [];
    }

    return Array.isArray(value) ? value : [value];
}

/** A segment a variable of the document is named after, whole, is that variable. */
function readablePathOf(
    base: string,
    declared: readonly PathVariable[],
): { address: string; variables: PathVariable[] } {
    const { url, named } = readableColonPath(
        base,
        declared.map((each) => each.key),
    );

    return {
        address: url,
        variables: declared.map((each) => ({ ...each, key: named(each.key) })),
    };
}

function pathParameter(name: string, variables: readonly PathVariable[]): InteropParameter {
    const variable = variables.find((each) => each.key === name);

    return {
        name,
        in: 'path',
        required: true,
        enabled: variable?.disabled !== true,
        value: variable?.value ?? '',
        ...described(variable?.description),
    };
}

/**
 * The rows of the query as text, for a url written as text: `name=value` split at the first `=`,
 * a name alone with no value, as Postman keeps it, and the value as written, encoded or not.
 */
function rowsOfQuery(query: string | undefined): QueryRow[] {
    return (query ?? '').split('&').map((pair) => {
        const [key, value] = splitAt(pair, '=');

        return { key, value: value ?? null };
    });
}

/** A row with neither name nor value is nothing; `value: null` is a name with no `=`. */
function queryParameters(rows: readonly QueryRow[]): InteropParameter[] {
    return rows.flatMap((row): InteropParameter[] => {
        const name = row.key ?? '';
        const value = row.value ?? '';

        if (name.trim() === '' && value === '') {
            return [];
        }

        return [
            {
                name,
                in: 'query',
                required: false,
                enabled: row.disabled !== true,
                value,
                ...(row.value === null ? { bare: true } : {}),
                ...described(row.description),
            },
        ];
    });
}
