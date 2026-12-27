import { environmentSecretKey, type ReadSecretValue, rememberSessionSecrets } from '@mandor/runner';
import type { Environment, Variable } from '@mandor/schema';
import { readGlobals } from '@mandor/store-fs';
import { globalsSecretKey } from '@mandor/vars';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { handedValues } from '../values/handed-values.js';

export type ValuesAsk = {
    found: FoundWorkspace;
    environment: Environment | null;
    /** `--var name=value`, as the person wrote them. */
    vars: readonly string[];
    env: Readonly<Record<string, string | undefined>>;
    /** What an agent asked for, above what the person handed. */
    agent?: Readonly<Record<string, string>> | undefined;
};

/**
 * The values a run starts with, and how it asks for the value of a secret by its key. The
 * person's go above every level on disk and point where the files would; an agent's resolve as
 * if a script had set them. Under a name marked secret they are secrets, and one the files
 * declare also answers for its key: hidden from scripts and kept from any destination a script
 * or an agent moves.
 */
export type RunValues = {
    handed: Record<string, string>;
    variables: Record<string, string>;
    readSecret: ReadSecretValue;
};

/** A secret the files declare: the key the app keeps its value under, and its name. */
type Kept = { key: string; name: string };

function secretsOf(variables: readonly Variable[], keyOf: (name: string) => string): Kept[] {
    return variables
        .filter((each) => each.enabled && each.secret)
        .map((each) => ({ key: keyOf(each.name), name: each.name }));
}

function environmentSecrets({ found, environment }: ValuesAsk): Kept[] {
    if (environment === null) {
        return [];
    }

    const place = {
        repo: found.repo.id,
        workspaceId: found.workspace.id,
        environmentId: environment.id,
    };

    return secretsOf(environment.variables, (name) => environmentSecretKey(place, name));
}

/**
 * What a run is handed, and its secrets learned: a secret has no value on disk, so the value it
 * was handed answers for the key the app keeps it under, and every report hides it from then on.
 */
export async function runValues(ask: ValuesAsk): Promise<RunValues> {
    const { repo } = ask.found;
    const globals = (await readGlobals(repo.root)).variables;
    const declared = [...(ask.environment?.variables ?? []), ...globals].filter((v) => v.enabled);
    const person = handedValues({
        vars: ask.vars,
        env: ask.env,
        declared: declared.map((each) => each.name),
    });
    const agent = ask.agent ?? {};
    const given = new Map(Object.entries({ ...person, ...agent }));
    const kept = [
        ...environmentSecrets(ask),
        ...secretsOf(globals, (name) => globalsSecretKey(repo.id, name)),
    ];
    const secrets = new Map(
        kept.flatMap(({ key, name }) => {
            const value = given.get(name);

            return value === undefined ? [] : [[key, value] as const];
        }),
    );

    rememberSessionSecrets([...secrets.values()]);

    return {
        handed: person,
        variables: { ...agent },
        readSecret: (key) => Promise.resolve(secrets.get(key) ?? null),
    };
}
