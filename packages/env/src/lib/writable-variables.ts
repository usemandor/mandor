import { variableNameSchema, type Variable } from '@mandor/schema';

import { keepSavedRow, savedRowOf } from './saved-rows.js';

/** The list on screen, as far as the file can take it. */
export type FileList = {
    variables: Variable[];
    /** The file holds all the screen says. */
    whole: boolean;
    /** Notes what the file holds of each row, once it holds it. */
    landed: () => void;
};

/**
 * Whether a row cannot be written as it is: it says something — a name or a value — under a
 * name no interpolation would ever match. A row left wholly empty says nothing; it is the
 * typist's next line, not a variable yet.
 */
export function blocksTheWrite(variable: Pick<Variable, 'name' | 'value'>): boolean {
    if (variable.name === '' && variable.value === '') {
        return false;
    }

    return !variableNameSchema.safeParse(variable.name).success;
}

/** What the file gets for one row on screen: the row, what it had there, or nothing. */
function fileRowOf(variable: Variable): Variable | null {
    const saved = savedRowOf(variable);
    const blank = variable.name === '' && variable.value === '';

    // A secret travels without its value: one that lost only its name still says something.
    if (blank && saved?.secret !== true) {
        return null;
    }

    if (variableNameSchema.safeParse(variable.name).success) {
        return variable;
    }

    // Marking a row as secret takes its value out of the file, however its name reads.
    if (saved !== null && variable.secret) {
        return { ...saved, secret: true };
    }

    return saved;
}

/**
 * A row that cannot be written stays on screen for the typist to finish and keeps in the file
 * what it had there; one the file never held stays out of it. Every other row is written.
 */
export function fileList(screen: readonly Variable[]): FileList {
    const rows = screen.map((variable) => ({ variable, written: fileRowOf(variable) }));

    return {
        variables: rows.flatMap(({ written }) => (written === null ? [] : [written])),
        whole: rows.every(({ variable, written }) => written === variable),
        landed: () => {
            for (const { variable, written } of rows) {
                keepSavedRow(variable, written);
            }
        },
    };
}
