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

/** The value a document may tell of a variable: one that is off or secret has none. */
export function tellableValueOf(name: string, variables: readonly Variable[]): string | undefined {
    return variables.find(
        (variable) => variable.name === name && variable.enabled && !variable.secret,
    )?.value;
}
