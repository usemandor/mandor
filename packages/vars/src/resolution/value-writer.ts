import {
    type Environment,
    markedSecretNames,
    type PlainVariable,
    scanTemplate,
    type Variable,
} from '@mandor/schema';

import { isDynamicName } from '../dynamic/dynamic-names.js';
import { composeScope } from './compose-scope.js';
import { type FoundVariable, lookupVariable } from './lookup-variable.js';
import { resolutionBudget, resolveText } from './resolve-text.js';

/** Where a text stands in a workspace, as far as its variables go. */
type PlaceVariables = {
    /** The variables of each folder above it, the closest first. */
    folders: readonly (readonly PlainVariable[])[];
    /** The variables of its collection. */
    collection: readonly PlainVariable[];
    /** The environment a connection names; without one the chosen one answers. */
    environmentId?: string | null | undefined;
    /**
     * The text is the head of a url: the servers of a document are made of it, one for each
     * environment, so nothing is written into it and a name of it is left only when none of
     * those environments, nor a level, gives it a value.
     */
    ofServers?: boolean | undefined;
};

export type ValueWriter = {
    /** The writer of the texts that stand at one place. */
    at: (place: PlaceVariables) => (text: string) => string;
    /** What gives a name its value at one place, as written; nothing for a secret. */
    lookupAt: (place: PlaceVariables) => (name: string) => FoundVariable | undefined;
    /** The names left as written so far: secret, switched off or defined nowhere. */
    unwritten: () => string[];
    /** The names left as written so far since each send makes their value anew, as `$uuid`. */
    generated: () => string[];
};

export type ValueWriterInput = {
    /** Every environment of the workspace: a secret mark in any of them holds for the name. */
    environments: readonly Environment[];
    /** The one the values are taken from; null takes none. */
    environmentId: string | null;
    globals: readonly Variable[];
    /** The environments whose servers go out, when not all of them do. */
    serving?: readonly string[] | undefined;
};

/**
 * Writes the value of each `{{name}}` into texts that leave the machine, with the precedence a
 * send has. It is handed no kept value and a name marked secret anywhere is defined at no level,
 * so neither a secret nor whatever a folder calls the same can reach the text, on its own or
 * inside another value: it stays as `{{name}}`.
 */
export function valueWriter({
    environments,
    environmentId,
    globals,
    serving,
}: ValueWriterInput): ValueWriter {
    const marked = new Set(
        markedSecretNames([...environments.flatMap((each) => each.variables), ...globals]),
    );
    const budget = resolutionBudget();
    const left = new Set<string>();
    const made = new Set<string>();

    const told = (variables: readonly PlainVariable[]) =>
        Object.fromEntries(
            variables
                .filter(({ enabled, name }) => enabled && !marked.has(name))
                .map(({ name, value }) => [name, value]),
        );

    const environmentOf = (id: string | null | undefined) =>
        environments.find((each) => each.id === id);

    const served = environments.filter((each) => serving?.includes(each.id) ?? true);

    const scopeAt = (place: PlaceVariables, asked = place.environmentId) => {
        const environment = environmentOf(asked) ?? environmentOf(environmentId);

        return composeScope({
            chain: [
                ...place.folders.map((each) => ({
                    level: 'folder' as const,
                    name: '',
                    values: told(each),
                })),
                { level: 'collection', name: '', values: told(place.collection) },
            ],
            environment: told(environment?.variables ?? []),
            globals: told(globals),
        });
    };

    const note = (name: string) => {
        (isDynamicName(name) ? made : left).add(name);
    };

    const headAt = (place: PlaceVariables) => (text: string) => {
        // With no environment to ask, the levels alone answer.
        const asked = served.length > 0 ? served.map(({ id }) => id) : [null];
        const [first = [], ...rest] = asked.map((id) =>
            resolveText(text, scopeAt(place, id)).missing.map(({ name }) => name),
        );

        first.filter((name) => rest.every((missing) => missing.includes(name))).forEach(note);

        return text;
    };

    const at = (place: PlaceVariables) => {
        if (place.ofServers === true) {
            return headAt(place);
        }

        const scope = scopeAt(place);

        return (text: string): string => {
            // A text that names nothing is left byte for byte, escaped braces included.
            if (scanTemplate(text).every(({ kind }) => kind === 'literal')) {
                return text;
            }

            const resolved = resolveText(text, scope, { budget });

            resolved.missing.forEach(({ name }) => {
                note(name);
            });

            return resolved.text;
        };
    };

    const lookupAt = (place: PlaceVariables) => {
        const scope = scopeAt(place);

        return (name: string) => lookupVariable(scope, name);
    };

    return {
        at,
        lookupAt,
        unwritten: () => [...left].sort(),
        generated: () => [...made].sort(),
    };
}
