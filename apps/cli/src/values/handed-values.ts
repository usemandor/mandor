import { UsageError } from '../cli/usage-error.js';

/** What a run is handed from outside: `--var` and the environment of the process. */
export type HandedAsk = {
    vars: readonly string[];
    env: Readonly<Record<string, string | undefined>>;
    /** The names the environment and the globals declare: only these are read from the process. */
    declared: readonly string[];
};

/** The variable of the process that sets `name`: the name in capitals, and `_` for the rest. */
export function processVariableOf(name: string): string {
    return `MANDOR_VAR_${name.toUpperCase().replace(/[^A-Z0-9]/gu, '_')}`;
}

/** `--var name=value`, cut at the first `=`: a value may hold more, and may be empty. */
function fromVars(vars: readonly string[]): Map<string, string> {
    const values = new Map<string, string>();

    for (const written of vars) {
        const cut = written.indexOf('=');

        if (cut <= 0) {
            throw new UsageError('Write each --var as name=value, with a name before the "=".');
        }

        values.set(written.slice(0, cut), written.slice(cut + 1));
    }

    return values;
}

function onlyName(key: string, names: readonly string[]): string {
    const [name] = names;

    if (name === undefined || names.length > 1) {
        const listed = names.map((each) => `"${each}"`).join(' and ');

        throw new UsageError(`${key} would set ${listed} at once: rename all but one.`);
    }

    return name;
}

/** The declared names the process sets and `--var` does not; two that fall on one variable fail. */
function fromEnv(ask: HandedAsk, handed: ReadonlyMap<string, string>): Map<string, string> {
    const byKey = new Map<string, string[]>();

    for (const name of new Set(ask.declared)) {
        const key = processVariableOf(name);

        if (!handed.has(name) && ask.env[key] !== undefined) {
            byKey.set(key, [...(byKey.get(key) ?? []), name]);
        }
    }

    return new Map([...byKey].map(([key, names]) => [onlyName(key, names), ask.env[key] ?? '']));
}

/**
 * The values a run starts with, above every level of the environment. `--var` sets any name and
 * wins; `MANDOR_VAR_<NAME>` sets only a name the run declares, so the rest of the process stays
 * out of it.
 */
export function handedValues(ask: HandedAsk): Record<string, string> {
    const handed = fromVars(ask.vars);

    return { ...Object.fromEntries(fromEnv(ask, handed)), ...Object.fromEntries(handed) };
}
