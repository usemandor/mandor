import { describe, expect, it } from 'vitest';

import { responseContract } from '../../src/request/response-contract.js';
import { answered, example, item } from './support/contract-fixture.js';

const HERO = '{"id":1,"name":"Ada"}';

function judged(text: string) {
    return responseContract(item([example()]), answered(text));
}

describe('the fields of an answer its schema does not name', () => {
    it('lists them and still matches', async () => {
        await expect(judged('{"id":1,"name":"Ada","cost":3}')).resolves.toEqual({
            result: 'matches',
            example: 'OK',
            undocumentedFields: ['/cost'],
        });
    });

    it('says nothing more of an answer that has none', async () => {
        await expect(judged(HERO)).resolves.toEqual({ result: 'matches', example: 'OK' });
    });

    it('cuts a long list and says how many are left', async () => {
        const extra = Object.fromEntries(
            Array.from({ length: 25 }, (_, at) => [`f${String(at)}`, at]),
        );
        const contract = await judged(JSON.stringify({ id: 1, name: 'Ada', ...extra }));

        expect(contract.undocumentedFields).toHaveLength(20);
        expect(contract.undocumentedMore).toBe(5);
    });
});
