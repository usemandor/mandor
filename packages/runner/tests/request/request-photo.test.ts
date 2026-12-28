import { describe, expect, it } from 'vitest';

import {
    createRequestItem,
    type FolderChainLevel,
    type RequestItem,
    type SendableBody,
} from '@mandor/schema';

import { applyScriptEffects, noEffects } from '../../src/request/apply-script-effects.js';
import { requestPhoto, sentHeaders } from '../../src/request/request-photo.js';

function line(key: string, value: string, enabled = true) {
    return { key, value, enabled };
}

const CHAIN: FolderChainLevel[] = [
    {
        level: 'collection',
        place: { kind: 'folder', path: 'Store' },
        name: 'Store',
        settings: { headers: [line('X-Store', '{{token}}'), line('Accept', '*/*')] },
    },
];

const REQUEST: RequestItem = {
    ...createRequestItem({ name: 'List' }),
    url: '{{baseUrl}}/orders',
    method: 'POST',
    headers: [line('Accept', 'text/plain'), line('X-Off', 'x', false), line('', 'nameless')],
    query: [line('page', '{{page}}'), line('off', '1', false)],
    body: { type: 'json', content: '{"a": "{{a}}"}' },
};

describe('requestPhoto', () => {
    it('shows the request as written, with the headers it inherits and only the lines that go', () => {
        expect(requestPhoto(CHAIN, noEffects(REQUEST))).toEqual({
            url: '{{baseUrl}}/orders',
            method: 'POST',
            headers: [
                { name: 'X-Store', value: '{{token}}' },
                { name: 'Accept', value: 'text/plain' },
            ],
            query: [{ name: 'page', value: '{{page}}' }],
            body: { type: 'json', text: '{"a": "{{a}}"}' },
        });
    });

    it('shows a JSON body as it goes on the wire, without its comments', () => {
        const content = '{\n    "a": "{{a}}", // the id\n}';
        const commented = { ...REQUEST, body: { type: 'json' as const, content } };

        expect(requestPhoto(CHAIN, noEffects(commented)).body?.text).toBe(
            '{\n    "a": "{{a}}" \n}',
        );
    });

    it('shows a body that is not text by its type alone', () => {
        const binary = { ...REQUEST, body: { type: 'binary' as const, file: 'secret.bin' } };

        expect(requestPhoto(CHAIN, noEffects(binary)).body).toEqual({ type: 'binary', text: '' });
    });

    it('shows the content of every body written as text', () => {
        const xml = { ...REQUEST, body: { type: 'xml' as const, content: '<a>{{a}}</a>' } };
        const text = { ...REQUEST, body: { type: 'text' as const, content: 'hello {{a}}' } };

        expect(requestPhoto(CHAIN, noEffects(xml)).body).toEqual({
            type: 'xml',
            text: '<a>{{a}}</a>',
        });
        expect(requestPhoto(CHAIN, noEffects(text)).body).toEqual({
            type: 'text',
            text: 'hello {{a}}',
        });
    });

    it.each<SendableBody>([
        { type: 'none' },
        { type: 'urlencoded', fields: [line('token', 'secret')] },
        { type: 'form', fields: [{ ...line('token', 'secret'), kind: 'text' }] },
        { type: 'graphql', query: '{ me { id } }', variables: '{"token":"secret"}' },
    ])('shows a $type body by its type alone, none of what it holds', (body) => {
        expect(requestPhoto(CHAIN, noEffects({ ...REQUEST, body })).body).toEqual({
            type: body.type,
            text: '',
        });
    });

    it('leaves out an inherited header a script deleted, here and in what is sent', () => {
        const applied = applyScriptEffects(REQUEST, [
            { kind: 'header', name: 'x-store', op: 'delete' },
        ]);

        expect(sentHeaders(CHAIN, applied).map(({ key }) => key)).toEqual(['Accept', 'X-Off', '']);
        expect(requestPhoto(CHAIN, applied).headers).toEqual([
            { name: 'Accept', value: 'text/plain' },
        ]);
    });
});
