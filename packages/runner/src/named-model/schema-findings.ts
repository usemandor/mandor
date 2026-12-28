import {
    compileSchema,
    cycleKeys,
    type NamedSchemas,
    resolvedSchema,
    type UncheckedModel,
    type UncheckedPattern,
} from '@mandor/validate';

import { uncheckedOf } from '../request/contract-differences.js';

/** What judging a schema finds, whole with the models it calls. */
export type SchemaFinding = {
    error: string | undefined;
    patterns: UncheckedPattern[];
    unchecked: UncheckedModel[];
};

/** Why a text is no schema; nothing when it is one. */
export function schemaError(text: string): string | undefined {
    const compiled = compileSchema(text);

    return !compiled.ok && 'message' in compiled ? compiled.message : undefined;
}

function findingOf(text: string, models: NamedSchemas): SchemaFinding {
    const { text: whole, unchecked } = resolvedSchema(text, models);
    const patterns = uncheckedOf(whole).uncheckedPatterns ?? [];

    return { error: schemaError(whole), patterns, unchecked };
}

/**
 * What each schema finds, judged once for those that cannot differ: the models of one cycle carry
 * each other whole, so judging every one of a thousand would be a thousand times the same.
 */
export function schemaFindings(texts: readonly string[], models: NamedSchemas): SchemaFinding[] {
    const keyOf = cycleKeys(models);
    const judged = new Map<string, SchemaFinding>();

    return texts.map((text) => {
        const key = keyOf(text) ?? text;
        const finding = judged.get(key) ?? findingOf(text, models);

        judged.set(key, finding);

        return finding;
    });
}
