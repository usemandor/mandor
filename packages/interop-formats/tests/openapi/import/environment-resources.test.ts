import { fingerprintOf, type InteropDocument, type InteropServer } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { environmentResourcesOf } from '../../../src/openapi/import/environment-resources.js';

function server(name: string, url: string, variables: InteropServer['variables'] = {}) {
    return { name, url, protocol: 'https', security: [], variables, extras: {} };
}

function documentWith(
    servers: InteropServer[],
    security: InteropDocument['security'] = {},
): InteropDocument {
    return {
        name: 'Pets',
        sourceId: 'abc',
        servers,
        security,
        channels: [],
        operations: [],
        defaultSecurity: [],
        payloadSchemas: {},
        notes: [],
        extras: {},
    };
}

function names(fields: Record<string, unknown>) {
    return (fields['variables'] as { name: string }[]).map((variable) => variable.name);
}

describe('the environments of an OpenAPI document', () => {
    it('makes one per server: baseUrl, its variables, and the ones the auth asks for', () => {
        const [environment] = environmentResourcesOf(
            documentWith(
                [
                    server('Production', 'https://{region}.pets.test:{port}/v1', {
                        region: { default: 'eu' },
                        port: { default: '443', enum: ['443', '8443'] },
                    }),
                ],
                { basic: { type: 'http', extras: { scheme: 'basic' } } },
            ),
        );

        expect(environment).toMatchObject({
            place: 'environment',
            itemKind: null,
            route: 'production',
            name: 'Production',
            degradations: [],
        });
        expect(environment?.fields).toEqual({
            name: 'Production',
            variables: [
                {
                    name: 'baseUrl',
                    value: 'https://{{region}}.pets.test:{{port}}/v1',
                    enabled: true,
                    secret: false,
                },
                { name: 'region', value: 'eu', enabled: true, secret: false },
                { name: 'port', value: '443', enabled: true, secret: false },
                { name: 'username', value: '', enabled: true, secret: false },
                { name: 'password', value: '', enabled: true, secret: false },
            ],
        });
    });

    it('owns the names of its variables and nothing of their values', () => {
        const [environment] = environmentResourcesOf(
            documentWith([server('Prod', 'https://a.test')]),
        );

        expect(environment?.origin).toEqual({
            kind: 'openapi',
            sourceId: 'abc',
            fingerprint: fingerprintOf({ name: 'Prod', variables: ['baseUrl'] }),
        });
    });

    it('gives two servers of one name two routes, and keeps a variable once', () => {
        const environments = environmentResourcesOf(
            documentWith(
                [
                    server('Prod', 'https://a.test', { baseUrl: { default: 'x' } }),
                    server('Prod', 'https://b.test'),
                ],
                {
                    a: { type: 'http', extras: { scheme: 'bearer' } },
                    b: { type: 'http', extras: { scheme: 'bearer' } },
                    c: { type: 'http', extras: { scheme: 'digest' } },
                },
            ),
        );

        expect(environments.map((each) => each.route)).toEqual(['prod', 'prod-2']);
        expect(names(environments[0]?.fields ?? {})).toEqual(['baseUrl', 'token']);
    });

    it('fills the variables the servers Mandor wrote for single operations were written with', () => {
        const written = (name: string, url: string, template: string) => ({
            ...server(name, url),
            extras: { 'x-mandor-url': template },
        });
        const own = [
            written('Production', 'https://files.test/v1', '{{filesUrl}}'),
            {
                ...written('Elsewhere', '{authHost}/token', '{{authHost}}/token'),
                variables: { authHost: { default: 'https://auth.test' } },
            },
            written('Staging', 'https://files.staging.test', '{{filesUrl}}'),
            server('Production', 'https://plain.test'),
        ];
        const environments = environmentResourcesOf({
            ...documentWith([
                server('Production', 'https://pets.test'),
                server('Staging', 'https://staging.test'),
            ]),
            operations: [
                {
                    name: 'upload',
                    channel: '/files',
                    direction: 'outgoing',
                    security: [],
                    extras: {},
                    http: {
                        method: 'POST',
                        path: '/files',
                        tags: [],
                        parameters: [],
                        responses: [],
                        security: null,
                        servers: own,
                    },
                },
            ],
        });
        const values = environments.map((each) =>
            (each.fields['variables'] as { name: string; value: string }[]).map(
                ({ name, value }) => [name, value],
            ),
        );

        expect(values).toEqual([
            [
                ['baseUrl', 'https://pets.test'],
                ['filesUrl', 'https://files.test/v1'],
                ['authHost', 'https://auth.test'],
            ],
            [
                ['baseUrl', 'https://staging.test'],
                ['authHost', 'https://auth.test'],
                ['filesUrl', 'https://files.staging.test'],
            ],
        ]);
    });

    it('makes a default environment with an empty baseUrl when the document has no server', () => {
        const [environment] = environmentResourcesOf(documentWith([]));

        expect(environment).toMatchObject({ route: 'default', name: 'default' });
        expect(environment?.fields['variables']).toEqual([
            { name: 'baseUrl', value: '', enabled: true, secret: false },
        ]);
    });
});
