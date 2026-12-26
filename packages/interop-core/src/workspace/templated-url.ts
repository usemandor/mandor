import { scanTemplate, type Variable } from '@mandor/schema';

import type { InteropServer } from '../ir/interop-document.js';

/**
 * An address a person wrote with `{{var}}`, the way a document writes one: each placeholder in
 * single braces, with the value it has here as its default. One with no value to tell, a secret
 * included, is named with an empty default: whoever reads the document knows it has to be filled.
 */
export function templatedUrlOf(
    address: string,
    variables: readonly Variable[],
): Pick<InteropServer, 'url' | 'variables'> {
    const named: InteropServer['variables'] = {};
    let url = '';

    for (const segment of scanTemplate(address)) {
        if (segment.kind === 'literal') {
            url += segment.text;

            continue;
        }

        url += `{${segment.name}}`;
        named[segment.name] = { default: tellableValueOf(segment.name, variables) ?? '' };
    }

    return { url, variables: named };
}

/** The variables a template is written with, once each, in the order they come. */
export function variableNamesIn(template: string): string[] {
    const names = scanTemplate(template).flatMap((segment) =>
        'name' in segment ? [segment.name] : [],
    );

    return [...new Set(names)];
}

/**
 * The value a document may tell of a variable: one that is off or secret has none. Of two rows
 * with one name the last is the one that is sent, and a secret in any of them makes it secret.
 */
export function tellableValueOf(name: string, variables: readonly Variable[]): string | undefined {
    const rows = variables.filter((variable) => variable.enabled && variable.name === name);

    return rows.some(({ secret }) => secret) ? undefined : rows.at(-1)?.value;
}
