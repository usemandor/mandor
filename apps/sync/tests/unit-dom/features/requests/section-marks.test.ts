import { describe, expect, it } from 'vitest';

import { marksOf } from '../../../../src/renderer/features/requests/lib/section-marks.js';
import { httpItem } from '../../support/http-item.js';

function line(key: string, enabled: boolean) {
    return { enabled, key, value: '' };
}

describe('what the strip says about each section', () => {
    it('a dot when the lines that go out exist, whatever their count', () => {
        const request = {
            ...httpItem({ name: 'counted' }),
            headers: [line('a', true), line('b', false), line('c', true)],
            query: [line('q', true)],
        };

        expect(marksOf(request, 'headers')).toEqual({ filled: true });
        expect(marksOf(request, 'params')).toEqual({ filled: true });
        expect(marksOf({ ...httpItem({ name: 'bare' }) }, 'headers')).toEqual({
            filled: false,
        });
    });

    it('counts the path with the query: a name in the url, or a row that keeps a value', () => {
        const bare = httpItem({ name: 'path' });

        expect(marksOf({ ...bare, url: '/a/:id' }, 'params')).toEqual({ filled: true });
        expect(marksOf({ ...bare, pathParams: [line('id', true)] }, 'params')).toEqual({
            filled: false,
        });
        expect(
            marksOf({ ...bare, pathParams: [{ ...line('id', true), value: '7' }] }, 'params'),
        ).toEqual({ filled: true });
    });

    it('marks a body, an auth and a description only when they hold something', () => {
        const empty = httpItem({ name: 'empty' });
        const full = {
            ...empty,
            auth: { token: 't', type: 'bearer' as const },
            body: { content: '{}', type: 'json' as const },
            description: 'Creates an order',
        };

        expect(marksOf(empty, 'body')).toEqual({ filled: false });
        expect(marksOf(empty, 'auth')).toEqual({ filled: false });
        expect(marksOf(empty, 'doc')).toEqual({ filled: false });
        expect(marksOf(full, 'body')).toEqual({ filled: true });
        expect(marksOf(full, 'auth')).toEqual({ filled: true });
        expect(marksOf(full, 'doc')).toEqual({ filled: true });
        expect(marksOf({ ...full, auth: { inherit: true } }, 'auth')).toEqual({ filled: false });
    });

    it('scripts hold a dot only with scripts of their own', () => {
        const request = {
            ...httpItem({ name: 'rich' }),
            examples: [{ body: '{}', contentType: 'application/json', name: '', status: '200' }],
        };

        expect(marksOf(request, 'scripts')).toEqual({ broken: false, filled: false });
        expect(marksOf(request, 'settings')).toEqual({});
    });

    it('scripts hold a dot too with a script the person wrote, and not with an empty map', () => {
        const request = httpItem({ name: 'own' });

        expect(
            marksOf({ ...request, scripts: { onResponse: { source: 'a()' } } }, 'scripts'),
        ).toEqual({ broken: false, filled: true });
        expect(marksOf({ ...request, scripts: {} }, 'scripts')).toEqual({
            broken: false,
            filled: false,
        });
    });

    /** A script brought in from another tool often speaks its words: the dot turns red. */
    it('marks the scripts broken, not green, once one of them stopped on the last send', () => {
        const written = {
            ...httpItem({ name: 'own' }),
            scripts: { onResponse: { source: 'pm.response.to.have.status(200)' } },
        };

        expect(marksOf(written, 'scripts', 'broken')).toEqual({ broken: true, filled: false });
    });

    it('nothing about the file travels in a section: the draft is the tab of the request to say', () => {
        const before = httpItem({ name: 'pedido' });
        const draft = { ...before, query: [line('q', true)], description: 'nueva' };

        expect(marksOf(draft, 'params')).toEqual({ filled: true });
        expect(marksOf(before, 'params')).toEqual({ filled: false });
    });

    it('leaves no dot on a schema nothing proves the body keeps', () => {
        const written = { ...httpItem({ name: 'unproven' }), bodySchema: '{"$ref":"Pedido"}' };

        expect(marksOf(written, 'schema', 'unproven')).toEqual({ broken: false, filled: false });
    });

    it('marks the schema green while the body keeps it, and broken once the body breaks it', () => {
        const written = {
            ...httpItem({ name: 'schema' }),
            bodySchema: '{"type":"object"}',
        };

        expect(marksOf(httpItem({ name: 'bare' }), 'schema')).toEqual({
            broken: false,
            filled: false,
        });
        expect(marksOf(written, 'schema')).toEqual({ broken: false, filled: true });
        expect(marksOf(written, 'schema', 'broken')).toEqual({ broken: true, filled: false });
        expect(marksOf(written, 'headers', 'broken')).toEqual({ filled: false });
    });
});
