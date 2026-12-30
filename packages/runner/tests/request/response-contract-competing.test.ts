import { describe, expect, it } from 'vitest';

import { responseContract } from '../../src/request/response-contract.js';
import { answered, example, item } from './support/contract-fixture.js';

function refusal(name: string, field: string) {
    const schema = {
        type: 'object',
        required: [field],
        properties: { [field]: { type: 'string' } },
        additionalProperties: false,
    };

    return example({ name, status: '400', schema: JSON.stringify(schema) });
}

const TWO = item([refusal('A', 'a'), refusal('B', 'b')]);

function refused(text: string) {
    return answered(text, { status: 400 });
}

describe('an answer several examples of one status document', () => {
    it('matches when it meets any of them, the one it meets named', async () => {
        await expect(responseContract(TWO, refused('{"a":"1"}'))).resolves.toEqual({
            result: 'matches',
            example: 'A',
        });
        await expect(responseContract(TWO, refused('{"b":"1"}'))).resolves.toEqual({
            result: 'matches',
            example: 'B',
        });
    });

    it('differs from the closest, and says how many were tried', async () => {
        const contract = await responseContract(TWO, refused('{"b":1}'));

        expect(contract).toMatchObject({ result: 'differs', example: 'B' });
        expect(contract.differences).toHaveLength(1);
        expect(contract.note).toContain('None of the 2 examples');
    });

    it('is left unchecked when none matches and one could not be judged', async () => {
        const broken = example({ name: 'Roto', status: '400', schema: '{"type":' });
        const contract = await responseContract(
            item([refusal('A', 'a'), broken]),
            refused('{"b":"1"}'),
        );

        expect(contract).toMatchObject({ result: 'unchecked', example: 'Roto' });
    });

    it('is read against the example of its content type, shape or not', async () => {
        const csv = example({ name: 'CSV', contentType: 'text/csv', body: 'x,y', schema: '' });
        const contract = await responseContract(
            item([example({ name: 'JSON' }), csv]),
            answered('x,y', { headers: [['content-type', 'text/csv']] }),
        );

        expect(contract).toEqual({ result: 'no-schema', example: 'CSV' });
    });
});

describe('a text of a type that is not JSON', () => {
    const XML = '<pet><id>1</id></pet>';
    const PET = '{"type":"object","properties":{"id":{"type":"integer"}}}';

    function xml(schema: string) {
        return item([example({ contentType: 'application/xml', schema, body: XML })]);
    }

    function came(text: string, type = 'application/xml') {
        return answered(text, { headers: [['content-type', type]] });
    }

    it('is unchecked under a schema that asks for no text, with its reason', async () => {
        const contract = await responseContract(xml(PET), came(XML));

        expect(contract).toMatchObject({ result: 'unchecked' });
        expect(contract.note).toContain('not JSON');
    });

    it('is judged as a string under a schema that admits one', async () => {
        await expect(responseContract(xml('{"type":"string"}'), came(XML))).resolves.toMatchObject({
            result: 'matches',
        });
    });

    it('still differs when another type came, or HTML where JSON was promised', async () => {
        await expect(
            responseContract(xml(PET), came('<html/>', 'text/html')),
        ).resolves.toMatchObject({ result: 'differs' });
        await expect(
            responseContract(item([example()]), came('<html/>', 'application/json')),
        ).resolves.toMatchObject({ result: 'differs' });
    });
});
