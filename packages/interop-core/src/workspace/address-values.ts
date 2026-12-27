import type { Environment, PlainVariable, Variable } from '@mandor/schema';
import { valueWriter } from '@mandor/vars';

import { singleNameOf, variableNamesIn } from './templated-url.js';

/** Where the values of the variables of an address come from. */
export type AddressSources = {
    environments: readonly Environment[];
    /** The one that answers; null when none does. */
    environmentId: string | null;
    globals: readonly Variable[];
    /** The variables of each folder above the request, the closest first. */
    folders: readonly (readonly PlainVariable[])[];
    collection: readonly PlainVariable[];
};

export type AddressValues = {
    /** What a send writes for a name; nothing when it leaves a variable as written. */
    valueOf: (name: string) => string | undefined;
    /** The template an address stands for, once the variables that only name another are followed. */
    aliasOf: (template: string) => string;
    /** Whether the environment gives a value to the template, by its names or those they hold. */
    saidByEnvironment: (template: string) => boolean;
};

/**
 * The values of an address with the resolution of a send: the same levels in the same order, the
 * same end for names that name each other, and nothing of a secret.
 */
export function addressValuesOf({
    environments,
    environmentId,
    globals,
    folders,
    collection,
}: AddressSources): AddressValues {
    const writer = valueWriter({ environments, environmentId, globals });
    const place = { folders, collection };
    const write = writer.at(place);
    const find = writer.lookupAt(place);

    function valueOf(name: string): string | undefined {
        const written = write(`{{${name}}}`);

        return variableNamesIn(written).length === 0 ? written : undefined;
    }

    function aliasOf(template: string): string {
        const seen = new Set<string>();
        let current = template;

        for (let name = singleNameOf(current); name !== undefined; name = singleNameOf(current)) {
            const value = find(name)?.value ?? '';

            if (seen.has(name)) {
                return template;
            }

            if (value === '') {
                return current;
            }

            seen.add(name);
            current = value;
        }

        return current;
    }

    function saidByEnvironment(template: string): boolean {
        const names = new Set(variableNamesIn(template));

        // A set walks what is added to it on the way, and each name once.
        for (const name of names) {
            const found = find(name);

            if (found?.level === 'environment' && found.value !== '') {
                return true;
            }

            variableNamesIn(found?.value ?? '').forEach((inner) => names.add(inner));
        }

        return false;
    }

    return { valueOf, aliasOf, saidByEnvironment };
}

/** The variables a template is written with, each with what a send writes for it. */
export function addressRows(template: string, { valueOf }: AddressValues): Variable[] {
    return variableNamesIn(template).map((name) => ({
        name,
        value: valueOf(name) ?? '',
        enabled: true,
        secret: false,
    }));
}
