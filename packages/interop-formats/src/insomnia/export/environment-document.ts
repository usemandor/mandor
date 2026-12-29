import type { FormatDocument } from '@mandor/interop-core';
import type { Environment, Variable } from '@mandor/schema';

import { insomniaIdOf } from './insomnia-id.js';
import { withInsomniaVariables } from './reference-of.js';

/** A level of the data: a value, or the level under a name. */
type Branch = Map<string, string | Branch>;

/** `api.host` as Insomnia nests it, unless a part is empty or a variable has the outer name. */
function pathOf(name: string, names: ReadonlySet<string>): string[] {
    const path = name.split('.');
    const taken = path.slice(1).some((_, index) => names.has(path.slice(0, index + 1).join('.')));

    return taken || path.includes('') ? [name] : path;
}

function place(tree: Branch, [head = '', ...rest]: readonly string[], value: string): void {
    if (rest.length === 0) {
        tree.set(head, value);

        return;
    }

    const held = tree.get(head);
    const inner: Branch = held instanceof Map ? held : new Map<string, string | Branch>();

    tree.set(head, inner);
    place(inner, rest, value);
}

function objectOf(tree: Branch): FormatDocument {
    return Object.fromEntries(
        [...tree].map(([key, held]) => [key, typeof held === 'string' ? held : objectOf(held)]),
    );
}

/**
 * The variables as the free JSON of an environment of Insomnia: a name and its value. A secret
 * leaves empty. Insomnia cannot switch a variable off, so one that is off does not leave.
 */
export function dataOf(variables: readonly Variable[]): FormatDocument {
    const sent = variables.filter((variable) => variable.enabled);
    const names = new Set(sent.map((variable) => variable.name));
    const data = new Map<string, string | Branch>();

    for (const { name, secret, value } of sent) {
        place(data, pathOf(name, names), secret ? '' : value);
    }

    return withInsomniaVariables(objectOf(data));
}

function environmentOf(
    name: string,
    where: readonly string[],
    variables: readonly Variable[],
): FormatDocument {
    return {
        name,
        meta: { id: insomniaIdOf('env', ...where), isPrivate: false },
        data: dataOf(variables),
    };
}

/**
 * The `environments` of a collection: the variables of the workspace are the base environment,
 * which every other one inherits from, and each environment of the workspace is a sub one.
 * Nothing is written when the workspace has neither.
 */
export function environmentsDocumentOf(
    collection: string,
    variables: readonly Variable[],
    environments: readonly Environment[],
): FormatDocument | undefined {
    if (variables.length === 0 && environments.length === 0) {
        return undefined;
    }

    return {
        ...environmentOf('Base Environment', [collection, 'base'], variables),
        subEnvironments: environments.map((environment) =>
            environmentOf(
                environment.name,
                [collection, 'sub', environment.id],
                environment.variables,
            ),
        ),
    };
}
