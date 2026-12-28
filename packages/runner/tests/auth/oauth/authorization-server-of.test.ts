import { customFetch } from 'oauth4webapi';
import { describe, expect, it } from 'vitest';

import { AuthTokenError } from '../../../src/auth/auth-token-error.js';
import {
    authorizationServerOf,
    requestOptionsOf,
} from '../../../src/auth/oauth/authorization-server-of.js';

describe('authorizationServerOf', () => {
    it('builds the server by hand from the endpoints, the issuer being the origin of the token url', () => {
        const { server } = authorizationServerOf({
            tokenUrl: 'https://idp.example/oauth/token',
            authorizationUrl: 'https://idp.example/oauth/authorize',
        });

        expect(server).toEqual({
            issuer: 'https://idp.example',
            token_endpoint: 'https://idp.example/oauth/token',
            authorization_endpoint: 'https://idp.example/oauth/authorize',
        });
    });

    it('leaves the authorization endpoint out when nobody gave one', () => {
        const { server } = authorizationServerOf({ tokenUrl: 'https://idp.example/token' });

        expect(server).not.toHaveProperty('authorization_endpoint');
    });

    it('does not ask for the insecure allowance on https', () => {
        expect(authorizationServerOf({ tokenUrl: 'https://idp.example/token' }).insecure).toBe(
            false,
        );
    });

    it('allows plain http, on this machine or on the network', () => {
        for (const host of ['127.0.0.1:8080', 'localhost:8080', '[::1]:8080', 'example.com']) {
            const { insecure } = authorizationServerOf({ tokenUrl: `http://${host}/token` });

            expect(insecure).toBe(true);
        }
    });

    it('asks for the allowance when only the authorization endpoint is plain http', () => {
        expect(
            authorizationServerOf({
                tokenUrl: 'https://idp.example/token',
                authorizationUrl: 'http://example.com/authorize',
            }).insecure,
        ).toBe(true);
    });

    it('refuses a scheme that is not http at all', () => {
        expect(() => authorizationServerOf({ tokenUrl: 'file:///etc/passwd' })).toThrow(
            AuthTokenError,
        );
        expect(() => authorizationServerOf({ tokenUrl: 'file:///etc/passwd' })).toThrow(
            expect.objectContaining({ code: 'auth-token-failed' }),
        );
    });

    it('fails as a token failure when the url is not a url', () => {
        expect(() => authorizationServerOf({ tokenUrl: '{{base}}/token' })).toThrow(
            expect.objectContaining({ code: 'auth-token-failed' }),
        );
    });

    it.each([
        ['{{base}}/token', 'the token endpoint is not an absolute url: {{base}}/token'],
        ['', 'the token endpoint is empty'],
        ['ftp://u:p@idp/t', 'the token endpoint is neither http nor https: ftp://idp/t'],
    ])('says which endpoint and what was left of it: %j', (tokenUrl, said) => {
        expect(() => authorizationServerOf({ tokenUrl })).toThrow(said);
    });

    it('names the authorization endpoint apart', () => {
        expect(() =>
            authorizationServerOf({
                tokenUrl: 'https://idp.example/token',
                authorizationUrl: '{{login}}',
            }),
        ).toThrow('the authorization endpoint is not an absolute url: {{login}}');
    });

    /** No request can carry them, and the refusal of the runtime repeats the password. */
    it('refuses a user and a password in the token url, without repeating them', () => {
        const refused = (): unknown =>
            authorizationServerOf({ tokenUrl: 'http://user:hunter2@idp.example/token' });

        expect(refused).toThrow('write them as client id and client secret');
        expect(refused).toThrow('(http://idp.example/token)');
        expect(refused).not.toThrow(/hunter2/u);
    });

    it('takes them in the authorization url, which a browser opens', () => {
        const { server } = authorizationServerOf({
            tokenUrl: 'https://idp.example/token',
            authorizationUrl: 'https://u:p@idp.example/authorize',
        });

        expect(server.authorization_endpoint).toContain('@idp.example');
    });
});

describe('requestOptionsOf', () => {
    /** The allowance is a symbol the library deprecated on purpose: it is counted, not named. */
    it('tells the library it may go plain only to an endpoint written in http', () => {
        const allowances = (tokenUrl: string): symbol[] => {
            const options = requestOptionsOf(
                authorizationServerOf({ tokenUrl }),
                undefined,
                undefined,
            );

            return Object.getOwnPropertySymbols(options).filter((symbol) => symbol !== customFetch);
        };

        expect(allowances('http://idp.example/token')).toHaveLength(1);
        expect(allowances('https://idp.example/token')).toEqual([]);
    });
});
