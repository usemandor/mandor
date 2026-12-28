import { parseYaml } from '@mandor/merge';
import { marksASecret, saysSecret } from '@mandor/store-fs';

type Listed = { name?: unknown; secret?: unknown; value?: unknown };

/** An entry of the list as a variable: one left empty or written by hand says nothing. */
function asListed(entry: unknown): Listed {
    return typeof entry === 'object' && entry !== null ? entry : {};
}

/** The variables a yaml text lists, or null when it cannot be read. */
function variablesIn(text: string): Listed[] | null {
    const document = parseYaml(text);
    const read = document.errors.length === 0 ? (document.toJS() as { variables?: unknown }) : null;

    if (read === null) {
        return null;
    }

    return Array.isArray(read.variables) ? read.variables.map(asListed) : [];
}

/** The names of the variables a text of an environment or of the globals marks as secret. */
export function secretNamesIn(text: string): string[] {
    const listed = marksASecret(text) ? (variablesIn(text) ?? []) : [];
    const secrets = listed.filter((variable) => saysSecret(variable.secret));

    return secrets.map((variable) => String(variable.name));
}

type Edit = { path: ['variables', number, 'value' | 'secret']; value: string | boolean };

/** What one variable whose name is secret somewhere needs changed. */
function editsOf(variable: Listed, at: number, keepMarked: boolean): Edit[] {
    const unmarked = keepMarked && !saysSecret(variable.secret);
    const edits: Edit[] = [];

    if ((variable.value ?? '') !== '' || unmarked) {
        edits.push({ path: ['variables', at, 'value'], value: '' });
    }

    if (unmarked) {
        edits.push({ path: ['variables', at, 'secret'], value: true });
    }

    return edits;
}

/**
 * A text of the history without the value of any variable that is a secret anywhere in sight,
 * so a value marked secret never comes back from the past. With `keepMarked`, the variable also
 * stays marked. Null for a text that cannot be read and marks a secret: what it holds cannot be
 * told apart.
 */
export function withoutSecrets(
    text: string,
    names: ReadonlySet<string>,
    keepMarked: boolean,
): string | null {
    const variables = variablesIn(text);

    if (variables === null) {
        return marksASecret(text) ? null : text;
    }

    const edits = variables.flatMap((variable, at) =>
        names.has(String(variable.name)) ? editsOf(variable, at, keepMarked) : [],
    );

    if (edits.length === 0) {
        return text;
    }

    const document = parseYaml(text);

    for (const edit of edits) {
        document.setIn(edit.path, edit.value);
    }

    return document.toString({ lineWidth: 0 });
}
