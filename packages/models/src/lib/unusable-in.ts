import { loadedSchemaChecker, unusableModels } from '@mandor/validate';

import type { UnusableIn } from './model-references.js';

const NONE: ReadonlySet<string> = new Set();

/** What judges by each read of the models: they are read once for every editor that asks. */
const judges = new WeakMap<Readonly<Record<string, string>>, UnusableIn>();

/** Which called models cannot be used; none while the models or the checker are not there yet. */
export function unusableIn(schemas: Readonly<Record<string, string>> | null): UnusableIn {
    if (schemas === null || loadedSchemaChecker() === null) {
        return () => NONE;
    }

    const known = judges.get(schemas);

    if (known !== undefined) {
        return known;
    }

    const judge = unusableModels(new Map(Object.entries(schemas)));

    judges.set(schemas, judge);

    return judge;
}
