import type { Variable } from '@mandor/schema';
import { z } from 'zod';

/** A variable as an agent sends it: its name, and only what changes of the rest. */
export const VARIABLE_SENT = z.strictObject({
    name: z.string(),
    value: z.string().optional().describe('Never for a secret.'),
    enabled: z.boolean().optional(),
    secret: z
        .boolean()
        .optional()
        .describe(
            'A secret is made by its name alone: the person types its value in the app, and nobody reads it back.',
        ),
});

export type VariableSent = z.infer<typeof VARIABLE_SENT>;

/** Refuses a value for a secret, and a secret made of a value the history already holds. */
function assertNoValue(sent: VariableSent, before: Variable | undefined, next: Variable): void {
    const { name } = next;

    if (next.secret && (sent.value ?? '') !== '') {
        throw new Error(
            `"${name}" is secret: send its name without a value. The person types the value in the app.`,
        );
    }

    if (next.secret && before?.secret === false && before.value !== '') {
        throw new Error(
            `"${name}" already holds a value, which the history keeps: the person makes it secret in the app, with a new value.`,
        );
    }
}

/**
 * Refuses what only the person may do with a secret. A value marked secret lives on their
 * machine: an agent neither writes one, nor marks one the history already holds, nor takes the
 * mark off a name the person will type a value into.
 */
function assertSecretRules(sent: VariableSent, before: Variable | undefined, next: Variable): void {
    assertNoValue(sent, before, next);

    if (before?.secret === true && !next.secret) {
        throw new Error(
            `"${next.name}" is secret: only the person takes that mark off, in the app.`,
        );
    }
}

/** The variable a change leaves, over the one there was; a new one starts empty and on. */
function changed(sent: VariableSent, before: Variable | undefined): Variable {
    const was = before ?? { name: sent.name, value: '', enabled: true, secret: false };
    const secret = sent.secret ?? was.secret;
    const next = {
        name: sent.name,
        value: secret ? '' : (sent.value ?? was.value),
        enabled: sent.enabled ?? was.enabled,
        secret,
    };

    assertSecretRules(sent, before, next);

    return next;
}

function assertNamed(before: readonly Variable[], set: readonly VariableSent[], remove: string[]) {
    const names = [...set.map(({ name }) => name), ...remove];
    const twice = names.find((name, at) => names.indexOf(name) !== at);
    const unknown = remove.find((name) => !before.some((variable) => variable.name === name));

    if (twice !== undefined) {
        throw new Error(`"${twice}" is named twice: each variable goes once, in set or in remove.`);
    }

    if (unknown !== undefined) {
        throw new Error(`No variable is named "${unknown}", so there is none to remove.`);
    }

    assertOneRow(before, set);
}

/**
 * Refuses a change by a name that two rows of a file edited by hand hold: a change by name cannot
 * tell which one it means, and writing both would leave a secret and a value as one.
 */
function assertOneRow(before: readonly Variable[], set: readonly VariableSent[]): void {
    const doubled = set.find(
        (sent) => before.filter((variable) => variable.name === sent.name).length > 1,
    );

    if (doubled !== undefined) {
        throw new Error(
            `"${doubled.name}" has more than one row in this file, so nothing was written. remove takes every row of that name; set it in a later call.`,
        );
    }
}

/**
 * Refuses to rewrite a file where the value of a secret was typed by hand: every write leaves a
 * secret empty, so the value would be lost before Mandor took it to this machine. The message
 * names the variables, never what they hold.
 */
export function assertNoTypedSecret(variables: readonly Variable[]): void {
    const typed = variables.filter((variable) => variable.secret && variable.value !== '');

    if (typed.length > 0) {
        const names = typed.map(({ name }) => `"${name}"`).join(', ');

        throw new Error(
            `The file holds a value typed by hand for the secret ${names}: writing it would lose it, so nothing was written. Ask the person to open Mandor, which keeps the value on this machine and takes it out of the file; then call again.`,
        );
    }
}

/**
 * The list of variables after a change by name: what is set keeps its place or goes at the end,
 * what is removed goes, and every other one stays as it was.
 */
export function changedVariables(
    before: readonly Variable[],
    set: readonly VariableSent[],
    remove: string[] = [],
): Variable[] {
    assertNamed(before, set, remove);

    const written = new Map(
        set.map((sent) => [
            sent.name,
            changed(
                sent,
                before.find(({ name }) => name === sent.name),
            ),
        ]),
    );
    const added = [...written.values()].filter(
        ({ name }) => !before.some((variable) => variable.name === name),
    );
    const kept = before
        .filter(({ name }) => !remove.includes(name))
        .map((variable) => written.get(variable.name) ?? variable);

    return [...kept, ...added];
}
