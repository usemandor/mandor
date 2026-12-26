import { describe, expect, it } from 'vitest';

import { asyncapiSchemeOf } from '../../../src/asyncapi/export/security-scheme-of.js';

describe('a security scheme as AsyncAPI writes it', () => {
    it('writes an api key sent in a request as httpApiKey, and leaves the broker one', () => {
        const key = { name: 'X-Key', in: 'header' };

        expect(asyncapiSchemeOf({ type: 'apiKey', extras: key })).toEqual({
            type: 'httpApiKey',
            ...key,
        });
        expect(asyncapiSchemeOf({ type: 'apiKey', extras: { in: 'user' } })).toEqual({
            type: 'apiKey',
            in: 'user',
        });
    });

    it('offers the scopes of a flow as the ones available, and keeps the rest as it is', () => {
        const flows = { clientCredentials: { tokenUrl: 't', scopes: { read: '' } }, implicit: 1 };

        expect(asyncapiSchemeOf({ type: 'oauth2', extras: { flows } })).toEqual({
            type: 'oauth2',
            flows: {
                clientCredentials: { tokenUrl: 't', availableScopes: { read: '' } },
                implicit: 1,
            },
        });
        expect(asyncapiSchemeOf({ type: 'http', extras: { scheme: 'bearer' } })).toEqual({
            type: 'http',
            scheme: 'bearer',
        });
    });
});
