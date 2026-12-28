import { compileSchema } from '../../src/compile-schema/compile-schema.js';
import { schemaToValue } from '../../src/schema-to-value/schema-to-value.js';
import { validateValue } from '../../src/validate-value/validate-value.js';

/**
 * What the checker says against the samples of a schema, one for each of a few seeds. The checker
 * must be loaded first.
 */
export function refusedSamples(schema: object, seeds = 20): unknown[] {
    const text = JSON.stringify(schema);
    const compiled = compileSchema(text);

    if (!compiled.ok) {
        throw new Error(`did not compile: ${text}`);
    }

    return Array.from({ length: seeds }, (_, seed) => seed).flatMap((seed) => {
        const value: unknown = JSON.parse(schemaToValue(text, { seed }));
        const issues = validateValue(compiled.schema, value) ?? [];

        return issues.length === 0 ? [] : [{ seed, value, issues }];
    });
}
