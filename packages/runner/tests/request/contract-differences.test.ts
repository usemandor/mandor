import { afterEach, describe, expect, it } from 'vitest';

import { responseContract } from '../../src/request/response-contract.js';
import { forgetSessionSecrets, rememberSessionSecrets } from '../../src/secret/session-secrets.js';
import { answered, example, item } from './support/contract-fixture.js';

afterEach(() => {
    forgetSessionSecrets();
});

/** Read through the contract, which is how `contract-differences.ts` is reached. */
describe('what a difference shows', () => {
    it('cuts a long value', async () => {
        const text = JSON.stringify({ id: 'x'.repeat(5_000), name: 'A' });
        const contract = await responseContract(item([example()]), answered(text));

        expect(contract.differences?.[0]?.got).toBe(`"${'x'.repeat(199)}…`);
    });

    it('lists the first twenty differences and counts the rest', async () => {
        const schema = '{"type":"array","items":{"type":"string"}}';
        const text = JSON.stringify(Array.from({ length: 25 }, (_, index) => index));
        const contract = await responseContract(item([example({ schema })]), answered(text));

        expect(contract.differences).toHaveLength(20);
        expect(contract.more).toBe(5);
    });

    /** Hidden before it is cut: a cut through a secret would leave half of it in the answer. */
    it('hides every secret a server repeats, in the value, the field and the cut', async () => {
        const secret = 'k3y-'.repeat(20);

        rememberSessionSecrets([secret]);

        const text = JSON.stringify({ id: `${'x'.repeat(160)}${secret}`, [secret]: 1 });
        const schema =
            '{"type":"object","properties":{"id":{"type":"integer"}},"additionalProperties":false}';
        const contract = await responseContract(item([example({ schema })]), answered(text));

        expect(contract.result).toBe('differs');
        expect(JSON.stringify(contract)).not.toContain('k3y-');
    });

    it('reads a pointer whose key carries a slash', async () => {
        const schema = '{"type":"object","properties":{"a/b":{"type":"string"}}}';
        const contract = await responseContract(item([example({ schema })]), answered('{"a/b":2}'));

        expect(contract.differences).toEqual([
            { field: '/a~1b', expected: 'must be string', got: '2' },
        ]);
    });
});
