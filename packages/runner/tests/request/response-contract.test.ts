import { describe, expect, it } from 'vitest';

import { responseContract } from '../../src/request/response-contract.js';
import { textContract } from '../../src/request/schema-verdict.js';
import { answered, example, item } from './support/contract-fixture.js';

describe('an answer against what its request documents', () => {
    it('matches the schema of the example of its status', async () => {
        const contract = await responseContract(
            item([example()]),
            answered('{"id":1,"name":"Ada"}'),
        );

        expect(contract).toEqual({ result: 'matches', example: 'OK' });
    });

    it('differs, naming each field with what was expected and what came', async () => {
        const contract = await responseContract(item([example()]), answered('{"id":"1"}'));

        expect(contract).toMatchObject({ result: 'differs', example: 'OK' });
        expect(contract.differences).toEqual(
            expect.arrayContaining([
                { field: '/id', expected: 'must be integer', got: '"1"' },
                {
                    field: '/name',
                    expected: "must have required property 'name'",
                    got: 'missing',
                },
            ]),
        );
    });

    it.each([
        ['iso-8859-1', 'base64', Buffer.from('{"id":1,"name":"año"}', 'latin1')],
        ['utf-16', 'base64', Buffer.from('\uFEFF{"id":1,"name":"año"}', 'utf16le')],
        ['utf-16le', 'utf8', Buffer.from('{"id":1,"name":"Ada"}', 'utf16le')],
        ['iso-2022-jp', 'utf8', Buffer.from('{"id":1,"name":"\u001B$BF|\u001B(B"}', 'latin1')],
    ] as const)('reads a body in the charset declared: %s', async (charset, encoding, bytes) => {
        const body =
            encoding === 'utf8'
                ? { kind: 'inline' as const, encoding, text: bytes.toString('utf8') }
                : { kind: 'inline' as const, encoding, data: bytes.toString('base64') };
        const headers: [string, string][] = [
            ['content-type', `application/json; charset=${charset}`],
        ];
        const contract = await responseContract(item([example()]), answered('', { body, headers }));

        expect(contract).toEqual({ result: 'matches', example: 'OK' });
    });

    it('does not judge bytes that are not text in the charset declared, or in utf-8', async () => {
        const data = Buffer.from('{"id":1,"name":"año"}', 'latin1').toString('base64');
        const contract = await responseContract(
            item([example()]),
            answered('', { body: { kind: 'inline', encoding: 'base64', data } }),
        );

        expect(contract).toMatchObject({ result: 'unchecked', note: 'The body is not text.' });
    });

    it('names the whole body when the value itself is refused', async () => {
        const contract = await responseContract(item([example()]), answered('[1]'));

        expect(contract.differences).toEqual([
            { field: '(the whole body)', expected: 'must be object', got: '[1]' },
        ]);
    });

    it('says that the example that judged is a shared response', async () => {
        const shared = item([example({ name: 'NotFound', $ref: 'NotFound' })]);
        const contract = await responseContract(shared, answered('{"id":1,"name":"Ada"}'));
        const own = await responseContract(item([example()]), answered('{"id":1,"name":"Ada"}'));

        expect(contract).toMatchObject({ example: 'NotFound', shared: true });
        expect(own.shared).toBeUndefined();
    });

    it('says beside the verdict how the body that left breaks its own shape', async () => {
        const asked = {
            ...item([example()], 'POST'),
            body: { type: 'json' as const, content: '{}' },
            bodySchema: '{"type":"object","required":["name"]}',
        };
        const sent = {
            method: 'POST',
            url: 'http://localhost/heroes',
            headers: [],
            bytes: new TextEncoder().encode('{}'),
        };
        const contract = await responseContract(asked, answered('{"id":1,"name":"Ada"}'), sent);

        expect(contract.result).toBe('matches');
        expect(contract.sentBody?.differences.map(({ field }) => field)).toEqual(['/name']);
    });

    it('is undocumented when no example has its status', async () => {
        const contract = await responseContract(item([example()]), answered('{}', { status: 404 }));

        expect(contract).toEqual({ result: 'undocumented' });
    });

    it('has no schema when the example of its status wrote none', async () => {
        const contract = await responseContract(
            item([example({ schema: undefined })]),
            answered('{}'),
        );

        expect(contract).toEqual({ result: 'no-schema', example: 'OK' });
    });

    it('takes the example of its status that has a schema over one without', async () => {
        const examples = [
            example({ name: 'Unwritten', schema: undefined }),
            example({ name: 'Plain', schema: '  ' }),
            example({ name: 'Shaped' }),
        ];
        const contract = await responseContract(item(examples), answered('{"id":1,"name":"A"}'));

        expect(contract).toEqual({ result: 'matches', example: 'Shaped' });
    });

    it('takes the example whose params the request sends', async () => {
        const full = example({
            name: 'Full',
            request: { query: [{ key: 'full', value: 'yes', enabled: true }] },
            schema: '{"type":"array"}',
        });
        const sent = {
            ...item([example(), full]),
            query: [{ key: 'full', value: 'yes', enabled: true }],
        };

        expect(await responseContract(sent, answered('[]'))).toEqual({
            result: 'matches',
            example: 'Full',
        });
    });
});

describe('a body the schema judges as text', () => {
    it('judges a body that is not JSON as the string it is, and says so', async () => {
        const contract = await responseContract(item([example()]), answered('<html></html>'));

        expect(contract).toMatchObject({
            result: 'differs',
            note: 'The body is not JSON: it was judged as a string.',
            differences: [
                { field: '(the whole body)', expected: 'must be object', got: '"<html></html>"' },
            ],
        });
    });

    it('reads a body that starts with a byte order mark', async () => {
        const text = '\u{FEFF}{"id":1,"name":"A"}';

        expect(await responseContract(item([example()]), answered(text))).toMatchObject({
            result: 'matches',
        });
    });

    it.each([null, '', '  \n'])('differs when the body is %j and a schema asks', async (text) => {
        const contract = await responseContract(item([example()]), answered(text));

        expect(contract.differences).toEqual([
            { field: '(the whole body)', expected: 'a body', got: 'an empty body' },
        ]);
    });
});

/** Why nothing was judged, so nobody reads a silence as a match. */
describe('an answer that cannot be checked', () => {
    const DEEP = `${'['.repeat(101)}${']'.repeat(101)}`;

    it.each([
        [
            'went to disk and no file answers for it',
            answered(null, {
                body: { kind: 'stored', ref: 'r', bytes: 9, contentType: 'application/json' },
            }),
            'cannot be read',
        ],
        [
            'is not text',
            answered(null, { body: { kind: 'inline', encoding: 'base64', data: 'AAAA' } }),
            'not text',
        ],
        ['nests too deep', answered(DEEP), 'nests too deep'],
    ])('says so when the body %s', async (_name, response, reason) => {
        const contract = await responseContract(item([example()]), response);

        expect(contract.result).toBe('unchecked');
        expect(contract.note).toContain(reason);
    });

    it('says so for a HEAD, which carries no body', async () => {
        const contract = await responseContract(item([example()], 'HEAD'), answered(null));

        expect(contract).toMatchObject({ result: 'unchecked', example: 'OK' });
        expect(contract.note).toContain('HEAD');
    });

    it.each(['{"$ref":"#"}', '{"allOf":[{"$ref":"#"}]}'])(
        'says so for a schema that refers to itself for ever: %s',
        async (schema) => {
            const contract = await responseContract(item([example({ schema })]), answered('{}'));

            expect(contract.result).toBe('unchecked');
            expect(contract.note).toContain('refers to itself');
        },
    );

    /**
     * A recursive reference to itself is not seen before the checker runs into it, and each level
     * under it is stack the checker spends without a slow turn of the loop.
     */
    it('says so for a schema the checker runs out of stack on', async () => {
        const schema = `{"$schema":"https://json-schema.org/draft/2019-09/schema","allOf":[${'{"allOf":['.repeat(20)}{"$recursiveRef":"#"}${']}'.repeat(20)}]}`;
        const contract = await responseContract(item([example({ schema })]), answered('{}'));

        expect(contract).toMatchObject({
            result: 'unchecked',
            note: 'The schema could not be applied to the answer.',
        });
    });

    it('says why the schema cannot be read', async () => {
        const contract = await responseContract(
            item([example({ schema: '{"type":' })]),
            answered('{}'),
        );

        expect(contract.result).toBe('unchecked');
        expect(contract.note).toContain('the schema is not JSON');
    });
});

describe('a text against a schema', () => {
    const schema = '{"type":"object","required":["id"],"properties":{"id":{"type":"integer"}}}';

    it('matches it, or differs naming each field', async () => {
        await expect(textContract(schema, '{"id":1}')).resolves.toEqual({ result: 'matches' });
        await expect(textContract(schema, '{"id":"1"}')).resolves.toEqual({
            result: 'differs',
            differences: [{ field: '/id', expected: 'must be integer', got: '"1"' }],
        });
    });

    it('is unchecked when the text cannot be judged', async () => {
        const deep = `${'['.repeat(5_000)}${']'.repeat(5_000)}`;

        await expect(textContract(schema, deep)).resolves.toMatchObject({ result: 'unchecked' });
    });
});
