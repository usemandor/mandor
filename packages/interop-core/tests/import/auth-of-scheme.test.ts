import { describe, expect, it } from 'vitest';

import { type AuthMapping, authNamed, degradation } from '../../src/index.js';

/** The auth of a scheme the document calls `own`. */
function authOf(type: string, extras: Record<string, unknown> = {}): AuthMapping {
    return authNamed('own', { own: { type, extras } });
}

describe('the auth a security scheme becomes', () => {
    it('maps basic and bearer to a template the person fills in', () => {
        expect(authOf('http', { scheme: 'Basic' })).toEqual({
            auth: { type: 'basic', username: '{{username}}', password: '{{password}}' },
            variables: ['username', 'password'],
        });
        expect(authOf('http', { scheme: 'bearer' })).toEqual({
            auth: { type: 'bearer', token: '{{token}}' },
            variables: ['token'],
        });
    });

    it('maps an api key with the place it travels in', () => {
        expect(authOf('apiKey', { name: 'X-Key', in: 'header' })).toEqual({
            auth: { type: 'apikey', name: 'X-Key', value: '{{apiKey}}', in: 'header' },
            variables: ['apiKey'],
        });
        expect(authOf('apiKey', { name: 'k', in: 'query' })).toMatchObject({
            auth: { in: 'query' },
        });
        expect(authOf('apiKey', { name: 'k', in: 'cookie' })).toMatchObject({
            auth: { in: 'cookie' },
        });
    });

    it('maps the client credentials flow with its scopes joined by a space', () => {
        const flows = {
            clientCredentials: {
                tokenUrl: 'https://auth.test/token',
                scopes: { read: '', write: '' },
            },
        };

        expect(authOf('oauth2', { flows })).toEqual({
            auth: {
                type: 'oauth2-client-credentials',
                tokenUrl: 'https://auth.test/token',
                clientId: '{{clientId}}',
                clientSecret: '{{clientSecret}}',
                clientAuth: 'basic',
                scope: 'read write',
            },
            variables: ['clientId', 'clientSecret'],
        });
    });

    it('maps the authorization code flow, and leaves the scope out when there is none', () => {
        const flows = {
            authorizationCode: {
                authorizationUrl: 'https://auth.test/authorize',
                tokenUrl: 'https://auth.test/token',
                scopes: {},
            },
        };

        expect(authOf('oauth2', { flows })).toEqual({
            auth: {
                type: 'oauth2-code-pkce',
                authorizationUrl: 'https://auth.test/authorize',
                tokenUrl: 'https://auth.test/token',
                clientId: '{{clientId}}',
            },
            variables: ['clientId'],
        });
    });

    it('reads the api key of a handshake as AsyncAPI calls it', () => {
        expect(authOf('httpApiKey', { name: 'X-Key', in: 'header' })).toMatchObject({
            auth: { type: 'apikey', name: 'X-Key', in: 'header' },
        });
    });

    it('asks for the scopes a scheme of AsyncAPI 3 needs, or else for all its flow offers', () => {
        const clientCredentials = {
            tokenUrl: 'https://auth.test/token',
            availableScopes: { read: '', write: '' },
        };
        const flows = { clientCredentials };

        expect(authOf('oauth2', { flows, scopes: ['read'] })).toMatchObject({
            auth: { scope: 'read' },
        });
        expect(authOf('oauth2', { flows })).toMatchObject({ auth: { scope: 'read write' } });
        expect(authOf('oauth2', { flows, scopes: [] })).not.toHaveProperty('auth.scope');
    });

    it.each([
        ['http', { scheme: 'digest' }, 'securityHttpUnsupported', { scheme: 'digest' }],
        ['http', {}, 'securityHttpUnsupported', { scheme: '' }],
        ['apiKey', { name: 'k', in: 'body' }, 'securityApiKeyPlace', { where: 'body' }],
        ['apiKey', { in: 'user' }, 'securityApiKeyPlace', { where: 'user' }],
        ['apiKey', { in: 'header' }, 'securityApiKeyUnplaced', {}],
        ['apiKey', {}, 'securityApiKeyUnplaced', {}],
        ['oauth2', { flows: { implicit: {} } }, 'securityFlowsUnsupported', { flows: 'implicit' }],
        ['oauth2', {}, 'securityFlowsUnsupported', { flows: '' }],
        [
            'oauth2',
            { flows: { clientCredentials: {} } },
            'securityFlowNoTokenUrl',
            { flow: 'clientCredentials' },
        ],
        [
            'oauth2',
            { flows: { authorizationCode: { tokenUrl: 't' } } },
            'securityFlowNoAuthorizationUrl',
            { flow: 'authorizationCode' },
        ],
        ['openIdConnect', {}, 'securityTypeUnsupported', { type: 'openIdConnect' }],
    ] as const)(
        'says by its name why a scheme of %s %j does not enter',
        (type, extras, code, values) => {
            expect(authOf(type, extras)).toEqual({
                reason: degradation(code, { ...values, name: 'own' }),
            });
        },
    );

    it('says that a scheme is not declared when nobody declares it', () => {
        expect(authNamed('token', {})).toEqual({
            reason: degradation('securityNotDeclared', { name: 'token' }),
        });
    });
});
