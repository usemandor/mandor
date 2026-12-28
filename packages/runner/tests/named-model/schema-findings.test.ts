import * as validate from '@mandor/validate';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { schemaFindings } from '../../src/named-model/schema-findings.js';

// The validator as it is, with its resolutions counted.
vi.mock('@mandor/validate', async (importOriginal) => {
    const real = await importOriginal<typeof validate>();

    return { ...real, resolvedSchema: vi.fn(real.resolvedSchema) };
});

const RING = 40;

/** Models that call each other in a ring, each saying which it is. */
function ring(first: object = {}): Map<string, string> {
    return new Map(
        Array.from({ length: RING }, (_, at) => {
            const next = { $ref: `M${String((at + 1) % RING)}` };
            const schema = { title: String(at), properties: { next }, ...(at === 0 ? first : {}) };

            return [`M${String(at)}`, JSON.stringify(schema)];
        }),
    );
}

beforeAll(async () => {
    await validate.loadSchemaChecker();
});

describe('what the schemas of models that call each other find', () => {
    it('is judged once for the whole ring, and told of each of them', () => {
        const models = ring({ type: 'nope' });
        const resolved = vi.mocked(validate.resolvedSchema);

        resolved.mockClear();

        const findings = schemaFindings([...models.values()], models);

        expect(resolved).toHaveBeenCalledTimes(1);
        expect(findings).toHaveLength(RING);
        expect(findings.every(({ error }) => error !== undefined)).toBe(true);
    });

    it('is judged apart for a schema that only calls into it', () => {
        const models = ring();
        const resolved = vi.mocked(validate.resolvedSchema);

        resolved.mockClear();
        schemaFindings(['{"$ref":"M0"}', ...models.values(), '{"$ref":"M1"}'], models);

        expect(resolved).toHaveBeenCalledTimes(3);
    });
});
