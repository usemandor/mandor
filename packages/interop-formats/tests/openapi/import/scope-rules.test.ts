import { degradation, type InteropServer } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { scopeRulesOf } from '../../../src/openapi/import/scope-rules.js';
import { documentOf } from '../support/interop-document.js';

function server(url: string, variables: InteropServer['variables'] = {}): InteropServer {
    return { name: 'default', url, protocol: 'https', security: [], variables, extras: {} };
}

const BEARER = { type: 'http', extras: { scheme: 'bearer' } };

const ASKS_BEARER = { security: { bearerAuth: BEARER }, defaultSecurity: ['bearerAuth'] };

describe('what an OpenAPI import leans on above its requests (scopeRulesOf)', () => {
    it('starts every request of a workspace from the baseUrl of its environment', () => {
        const document = documentOf({ servers: [server('https://api.test/v1')] });

        expect(scopeRulesOf('workspace').base(document)).toBe('{{baseUrl}}');
    });

    it('starts every request of a collection from the first server the document lists', () => {
        const document = documentOf({
            servers: [server('https://api.test/v1'), server('https://staging.test')],
        });

        expect(scopeRulesOf('collection').base(document)).toBe('https://api.test/v1');
    });

    it('writes the server of a collection with the defaults of its variables, and no closing slash', () => {
        const document = documentOf({
            servers: [
                server('https://{region}.api.test/{version}/', {
                    region: { default: 'eu' },
                    version: { default: 'v2' },
                }),
            ],
        });

        expect(scopeRulesOf('collection').base(document)).toBe('https://eu.api.test/v2');
    });

    it('keeps the variable of an address the server gives no default for, as a variable of Mandor', () => {
        const document = documentOf({ servers: [server('https://{tenant}.api.test')] });

        expect(scopeRulesOf('collection').base(document)).toBe('https://{{tenant}}.api.test');
    });

    it('starts from nothing when the document names no server', () => {
        expect(scopeRulesOf('collection').base(documentOf())).toBe('');
    });

    it('keeps the url Mandor wrote for an operation with a server of its own, in a workspace', () => {
        const own = server('https://{region}.files.test/', { region: { default: 'eu' } });
        const written = { ...own, extras: { 'x-mandor-url': '{{filesUrl}}' } };

        expect(scopeRulesOf('workspace').ownBase(written)).toBe('{{filesUrl}}');
        expect(scopeRulesOf('workspace').ownBase(own)).toBe('https://eu.files.test');
        expect(scopeRulesOf('collection').ownBase(written)).toBe('https://eu.files.test');
    });

    it('lets a request of the workspace inherit the scheme the workspace file carries', () => {
        const document = documentOf(ASKS_BEARER);

        expect(scopeRulesOf('workspace').inheritedScheme(document)).toBe('bearerAuth');
        expect(scopeRulesOf('workspace').inheritedScheme(documentOf())).toBeUndefined();
    });

    it('leaves a request of a collection its own auth: there is no workspace file to inherit from', () => {
        const document = documentOf(ASKS_BEARER);

        expect(scopeRulesOf('collection').inheritedScheme(document)).toBeUndefined();
    });

    it('says none of a public request only where something above would lend it a credential', () => {
        const declares = documentOf({ security: { bearerAuth: BEARER } });
        const { publicAuth: ofWorkspace } = scopeRulesOf('workspace');
        const { publicAuth: ofCollection } = scopeRulesOf('collection');

        expect(ofWorkspace(documentOf(ASKS_BEARER))).toEqual({ type: 'none' });
        expect(ofWorkspace(declares)).toBeUndefined();
        expect(ofCollection(declares)).toEqual({ type: 'none' });
        expect(ofCollection(documentOf())).toBeUndefined();
    });

    it('makes above a workspace what its requests lean on, and nothing above a collection', () => {
        const document = documentOf({
            servers: [server('https://api.test/v1')],
            ...ASKS_BEARER,
        });

        expect(
            scopeRulesOf('workspace')
                .above(document)
                .map(({ place }) => place),
        ).toEqual(['workspace', 'environment']);
        expect(scopeRulesOf('collection').above(document)).toEqual([]);
    });

    it('says of a collection that its requests know only the first of the servers', () => {
        const [api, staging] = [server('https://api.test/v1'), server('https://staging.test')];
        const { notes } = scopeRulesOf('collection');

        expect(notes(documentOf({ servers: [api, staging] }))).toEqual([
            degradation('onlyFirstServer', { servers: '2', address: 'https://api.test/v1' }),
        ]);
        expect(notes(documentOf({ servers: [api] }))).toEqual([]);
        expect(scopeRulesOf('workspace').notes(documentOf({ servers: [api, staging] }))).toEqual(
            [],
        );
    });

    it('says of a collection the values its address was written with', () => {
        const document = documentOf({
            servers: [server('https://{region}.api.test', { region: { default: 'eu' } })],
        });

        expect(scopeRulesOf('collection').notes(document)).toEqual([
            degradation('serverVariablesFilled', { server: 'default', values: 'region = eu' }),
        ]);
        expect(scopeRulesOf('workspace').notes(document)).toEqual([]);
    });

    it('says that there is no server to point at, and of a workspace the auth it cannot hold', () => {
        const document = documentOf({
            security: { digest: { type: 'http', extras: { scheme: 'digest' } } },
            defaultSecurity: ['digest'],
        });

        expect(scopeRulesOf('collection').notes(document)).toEqual([degradation('noServer')]);
        expect(scopeRulesOf('workspace').notes(document)).toEqual([
            degradation('securityHttpUnsupported', { name: 'digest', scheme: 'digest' }),
            degradation('noServer'),
        ]);
    });
});
