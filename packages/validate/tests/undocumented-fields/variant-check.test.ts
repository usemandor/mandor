import { beforeAll, describe, expect, it, vi } from 'vitest';

import { compileSchema } from '../../src/compile-schema/compile-schema.js';
import { schemaOf } from '../../src/compiled-schema/compiled-schema.js';
import { loadSchemaChecker } from '../../src/schema-checker/schema-checker.js';
import { variantCheck } from '../../src/undocumented-fields/variant-check.js';

beforeAll(async () => {
    await loadSchemaChecker();
});

const TEXT = { type: 'string' };
const ROOT = { anyOf: [TEXT, { type: 'number' }] };

describe('judging a value against one part of a schema', () => {
    it('answers for that part alone, and does not rule out one it cannot reach', () => {
        const compiled = compileSchema(JSON.stringify(ROOT));

        const read = compiled.ok ? schemaOf(compiled.schema) : undefined;

        if (read === undefined) {
            throw new Error('the schema of the test does not compile');
        }

        const meets = variantCheck(ROOT, read.node);

        expect([meets(TEXT, 'a'), meets(TEXT, 1)]).toEqual([true, false]);
        expect(variantCheck({ $defs: { gone: TEXT } }, read.node)(TEXT, 1)).toBe(true);
    });

    it('finds the node of a part once, however many values are judged against it', () => {
        const compiled = compileSchema(JSON.stringify(ROOT));

        const read = compiled.ok ? schemaOf(compiled.schema) : undefined;

        if (read === undefined) {
            throw new Error('the schema of the test does not compile');
        }

        const found = vi.spyOn(read.node, 'getNodeRef');
        const meets = variantCheck(ROOT, read.node);

        expect([meets(TEXT, 'a'), meets(TEXT, 1), meets(TEXT, 'b')]).toEqual([true, false, true]);
        expect(found).toHaveBeenCalledTimes(1);
    });

    it('does not rule out a part the document does not write', () => {
        const compiled = compileSchema(JSON.stringify(ROOT));

        const read = compiled.ok ? schemaOf(compiled.schema) : undefined;

        if (read === undefined) {
            throw new Error('the schema of the test does not compile');
        }

        expect(variantCheck(ROOT, read.node)({ type: 'string' }, true)).toBe(true);
    });
});
