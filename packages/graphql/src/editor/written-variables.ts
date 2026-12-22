import { visit } from 'jsonc-parser';

/**
 * A `{{name}}` template: a value the parser cannot read until it is resolved. One left open stops
 * at a quote, a backslash or a line break, so it does not swallow the keys up to another `}}`.
 */
const TEMPLATE = /\{\{[^}"\\\n]*\}\}/gu;

/**
 * How many variables the text of an operation writes: the keys of its object, however deep their
 * values go. The text is JSON as the editor of it reads it, so comments and a trailing comma
 * pass, a text left halfway counts the keys already written, and a template stands for a value
 * even bare, where the parser would lose the keys after it. A key written twice is one variable.
 * Anything but an object writes none.
 */
export function writtenVariables(text: string): number {
    const names = new Set<string>();

    visit(
        text.replace(TEMPLATE, '0'),
        {
            onObjectProperty: (name, ...place) => {
                // The last thing the parser says of a key is where its object sits: a path with
                // no steps is the object of the variables itself, not one inside a value.
                const pathOfObject = place[4];

                if (pathOfObject().length === 0) {
                    names.add(name);
                }
            },
        },
        { allowTrailingComma: true },
    );

    return names.size;
}
