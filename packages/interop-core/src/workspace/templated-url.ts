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
    const url = writtenWith(address, (name) => {
        named[name] = { default: tellableValueOf(name, variables) ?? '' };

        return `{${name}}`;
    });

    return { url, variables: named };
}

/** A template with each of its placeholders written over; the rest of it stays as it is. */
export function writtenWith(template: string, write: (name: string) => string): string {
    return scanTemplate(template)
        .map((each) => ('name' in each ? write(each.name) : each.text))
        .join('');
}

/** The name of a template that is one variable and nothing else: its value is what it says. */
export function singleNameOf(template: string): string | undefined {
    const [only, ...rest] = scanTemplate(template);

    return rest.length === 0 && only?.kind === 'variable' ? only.name : undefined;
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
