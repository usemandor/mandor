import { describe, expect, it } from 'vitest';

import { claimedByParts, claimOfHeld } from '../../src/plan/follow-by-parts.js';
import { fingerprintOf } from '../../src/plan/fingerprint-of.js';
import { claimKeepingStood, withVariablesKept } from '../../src/plan/keep-variables.js';
import { spotOf } from '../../src/plan/spot-of.js';
import type { ExistingResource } from '../../src/resource/existing-resource.js';
import type { ImportResource } from '../../src/resource/import-resource.js';

function arriving(fields: Record<string, unknown>, madeUp: string[] = []): ImportResource {
    return {
        place: 'item',
        route: 'shop/list',
        name: 'List',
        fields,
        itemKind: 'request',
        origin: {
            kind: 'openapi',
            sourceId: 's',
            key: 'k',
            fingerprint: fingerprintOf({ name: 'List', ...fields }),
        },
        degradations: [],
        madeUp,
    };
}

function kept(
    held: Record<string, unknown>,
    brought: ImportResource,
    extra: ImportResource[] = [],
) {
    const current: ExistingResource = {
        place: 'item',
        route: brought.route,
        name: brought.name,
        origin: claimedByParts(arriving(held)).origin,
        itemKind: 'request',
        fingerprint: claimOfHeld('item', brought.name, held),
        fields: held,
    };
    const standing = new Map([[spotOf(current), current]]);

    return withVariablesKept([...extra, brought], standing).at(-1);
}

function answer(name: string, body: string, status = '200') {
    return { name, status, contentType: 'application/json', body };
}

describe('the variables a request holds over what a document brings', () => {
    it('keeps a row whose schema is a model the document calls', () => {
        const model: ImportResource = {
            ...arriving({ schema: '{"type":"string","examples":["abcd1234"]}' }),
            place: 'model',
            itemKind: null,
            route: 'Id',
            name: 'Id',
        };
        const row = { key: 'owner', schema: '{"$ref":"Id"}' };
        const resource = kept(
            { query: [{ ...row, value: '{{id}}' }] },
            arriving({ query: [{ ...row, value: 'abcd1234' }] }),
            [model],
        );

        expect(resource?.fields['query']).toEqual([{ ...row, value: '{{id}}' }]);
        expect(resource?.stood?.parts).not.toHaveLength(0);
    });

    it('keeps a body and an answer the import made up, whatever their schema', () => {
        const held = {
            body: { type: 'json', content: '{"id":"{{id}}"}' },
            examples: [answer('found', '{"id":"{{id}}"}')],
        };
        const made = arriving(
            {
                body: { type: 'json', content: '{"id":"string"}' },
                examples: [answer('200', '{"id":"string"}')],
            },
            ['body', '200 200'],
        );

        expect(kept(held, made)?.fields).toEqual(held);
    });

    it('keeps the fields of a form one by one', () => {
        const bodySchema = '{"type":"object","properties":{"id":{"type":"string","default":"d"}}}';
        const fields = (id: string, title: string) => ({
            body: {
                type: 'urlencoded',
                fields: [
                    { key: 'id', value: id, enabled: true },
                    { key: 'title', value: title, enabled: true },
                ],
            },
            bodySchema,
        });
        const resource = kept(fields('{{id}}', 'a'), arriving(fields('', 'b')));

        expect(resource?.fields).toEqual(fields('{{id}}', 'b'));
    });

    it('keeps an answer the document has no way to show, where it stood', () => {
        const schema = '{"type":"object","properties":{"id":{"type":"string","pattern":"^1"}}}';
        const gone = { ...answer('gone', '{"id":"{{id}}"}', '404'), schema };
        const held = { examples: [gone, answer('200', '{}')] };

        expect(kept(held, arriving({ examples: [answer('200', '{}')] }))?.fields).toEqual(held);
    });

    it('takes the body of the document when it is of another type, or without fields', () => {
        const held = { body: { type: 'urlencoded', fields: [{ key: 'id', value: '{{id}}' }] } };
        const json = arriving({ body: { type: 'json', content: '{}' } });
        const bare = arriving({ body: { type: 'urlencoded' } });

        expect(kept(held, json)).toBe(json);
        expect(kept(held, bare)).toBe(bare);
    });

    it('keeps a repeated field of a form by the schema of its items', () => {
        const bodySchema =
            '{"type":"object","properties":{"id":{"type":"array","items":{"type":"string","examples":["abcd"]}}}}';
        const fields = (id: string) => ({
            body: { type: 'urlencoded', fields: [{ key: 'id', value: id }] },
            bodySchema,
        });

        expect(kept(fields('{{id}}'), arriving(fields('abcd')))?.fields).toEqual(fields('{{id}}'));
        expect(kept(fields('{{id}}'), arriving(fields('own')))?.fields).toEqual(fields('own'));
    });

    it('takes an answer that held no variable, and a new one, as the document says them', () => {
        const held = { url: '{{base}}', examples: [answer('200', '{"a":1}')] };
        const brought = { url: '/a', examples: [answer('200', '{"a":2}'), answer('404', '{}')] };

        expect(kept(held, arriving(brought))?.fields).toEqual(brought);
    });

    it('leaves what another format brings, and what another source wrote', () => {
        const held = { url: '/a', query: [{ key: 'q', value: '{{id}}' }] };
        const brought = arriving({ url: '/a', query: [{ key: 'q', value: '' }] });
        const postman = { ...brought, origin: { ...brought.origin, kind: 'postman' as const } };
        const other = { ...brought, origin: { ...brought.origin, sourceId: 'other' } };

        expect(kept(held, postman)).toBe(postman);
        expect(kept(held, other)).toBe(other);
    });
});

describe('the claim of a part the document only stood in for', () => {
    const stood = { parts: ['q/1~'], said: 'raw' };

    it('is what it was when nobody had changed it', () => {
        const claims = { claimed: 'all=a;q/1~=x', held: 'all=a;q/1~=x' };

        expect(claimKeepingStood('all=b;q/1~=x', claims, stood)).toBe('all=b;q/1~=x');
    });

    it('stays the change of the person, the whole as the document said it', () => {
        const claims = { claimed: 'all=a;q/1~=x', held: 'all=c;q/1~=y' };

        expect(claimKeepingStood('all=b;q/1~=y', claims, stood)).toBe('all=raw;q/1~=x');
    });
});
