import type { HttpSend } from '@mandor/schema';
import { pathPlaceholdersOf } from '@mandor/vars';

import { resolvedPairs, resolvedText } from './request-templates.js';

/**
 * What a request is left written with: the variables nothing gives a value, the `:name` of its
 * path no row fills among them, and apart the ones marked secret. Names only, never a value.
 */
export type Unfilled = {
    undefinedVariables: string[];
    secrets: string[];
    /** Of those secrets, the ones neither the environment nor the globals declare. */
    undeclared?: string[];
};

/** A request as its templates resolved, keyed as `requestTemplates` names them. */
export type ResolvedNames = {
    request: Pick<HttpSend, 'pathParams'>;
    values: Readonly<Record<string, string>>;
    missing: readonly { name: string; field: string }[];
    secretNames: readonly string[];
    declaredNames?: readonly string[] | undefined;
};

const PATH_FIELD = /^(path:\d+:)/u;

/** A path row the url names no `:name` for is not sent: what it lacks changes nothing. */
function isSent(field: string, { values }: ResolvedNames, params: readonly string[]): boolean {
    const row = PATH_FIELD.exec(field)?.[1];

    return row === undefined || params.includes(resolvedText(values, `${row}key`));
}

/** The `:name` of the url that no row gives a value: they go as written. */
function bareParams(
    { request, values }: ResolvedNames,
    params: readonly string[],
): readonly string[] {
    const rows = resolvedPairs('path', request.pathParams, values);

    return params
        .filter((name) => (rows.find(([key]) => key === name)?.[1] ?? '') === '')
        .map((name) => `:${name}`);
}

export function unfilledNamesOf(resolved: ResolvedNames): Unfilled {
    const { values, missing, secretNames, declaredNames } = resolved;
    const params = pathPlaceholdersOf(resolvedText(values, 'url'));
    const sent = missing.filter(({ field }) => isSent(field, resolved, params));
    const names = [...new Set(sent.map(({ name }) => name))];
    const secrets = names.filter((name) => secretNames.includes(name));
    const variables = names.filter((name) => !secretNames.includes(name));

    const undeclared =
        declaredNames === undefined ? [] : secrets.filter((name) => !declaredNames.includes(name));

    return {
        undefinedVariables: [...variables, ...bareParams(resolved, params)],
        secrets,
        ...(undeclared.length === 0 ? {} : { undeclared }),
    };
}
