import { describe, expect, it } from 'vitest';

import {
    handshakeHeaders,
    handshakeParams,
    headersWithAuth,
    socketioFieldsOf,
    templatesOf,
    urlWithAuthQuery,
} from '../../src/socket/ws-open-parts.js';

const TEMPLATE = {
    url: 'wss://echo.example/socket',
    headers: { 'X-Mine': '{{a}}' },
    params: [
        { key: 'page', value: '{{p}}', enabled: true },
        { key: 'off', value: 'x', enabled: false },
        { key: '', value: 'blank', enabled: true },
    ],
};

describe('the parts of a handshake', () => {
    it('names every template by key: the url, each header, each side of each param', () => {
        expect(templatesOf(TEMPLATE)).toEqual({
            url: 'wss://echo.example/socket',
            'headerName:X-Mine': 'X-Mine',
            'header:X-Mine': '{{a}}',
            'param:0:key': 'page',
            'param:0:value': '{{p}}',
            'param:1:key': 'off',
            'param:1:value': 'x',
            'param:2:key': '',
            'param:2:value': 'blank',
        });
    });

    it('reads the headers and the params that are on back out of the resolved values', () => {
        const values = { 'header:X-Mine': '1', 'param:0:value': '2', url: 'wss://x' };

        expect(handshakeHeaders(values)).toEqual({ 'X-Mine': '1' });
        expect(handshakeParams(values, TEMPLATE)).toEqual([
            ['page', '2'],
            ['', 'blank'],
        ]);
    });

    it('keeps as written what no value was resolved for', () => {
        expect(handshakeParams({}, TEMPLATE)).toEqual([
            ['page', '{{p}}'],
            ['', 'blank'],
        ]);
        expect(
            handshakeParams({}, { url: '', params: [{ key: 'page', value: '', enabled: true }] }),
        ).toEqual([['page', '']]);
        expect(
            handshakeParams(
                {},
                { url: '', params: [{ bare: true, key: 'wsdl', value: '', enabled: true }] },
            ),
        ).toEqual([['wsdl', null]]);
        expect(socketioFieldsOf({ auth: { token: '{{t}}' } }, {})).toEqual({
            auth: { token: '{{t}}' },
        });
    });

    it('takes the name of a header as it resolved, the last one winning a repeated name', () => {
        const values = {
            'headerName:X-{{a}}': 'X-Same',
            'header:X-{{a}}': 'first',
            'headerName:X-{{b}}': 'X-Same',
            'header:X-{{b}}': 'second',
        };

        expect(handshakeHeaders(values)).toEqual({ 'X-Same': 'second' });
    });

    it('lets a header the template wrote win over the auth, in any case', () => {
        expect(
            headersWithAuth({ authorization: 'mine' }, [
                ['Authorization', 'auth'],
                ['X-Key', 'k'],
            ]),
        ).toEqual({ 'X-Key': 'k', authorization: 'mine' });
    });

    it('appends the query to the url, and leaves a url with none as it was', () => {
        expect(urlWithAuthQuery('wss://echo.example/socket?a=1', { written: [['b', '2']] })).toBe(
            'wss://echo.example/socket?a=1&b=2',
        );
        expect(urlWithAuthQuery('wss://{{host}}', { written: [] })).toBe('wss://{{host}}');
    });

    it('sends a param as written and the credential of the auth literally', () => {
        const url = urlWithAuthQuery('wss://echo.example/socket', {
            written: [['q', 'a%20b+c d']],
            literal: [['key', 'a+b%20']],
        });

        expect(url).toBe('wss://echo.example/socket?q=a%20b+c%20d&key=a%2Bb%2520');
    });
});
