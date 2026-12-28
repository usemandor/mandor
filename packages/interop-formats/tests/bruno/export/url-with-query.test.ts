import { describe, expect, it } from 'vitest';

import type { RequestLine } from '@mandor/schema';

import { urlWithQuery } from '../../../src/bruno/export/url-with-query.js';

describe('urlWithQuery', () => {
    function written(url: string, query: RequestLine[], encodeUrl?: boolean): string {
        return urlWithQuery({ url, query, encodeUrl });
    }

    it('leaves the url as it is when nothing is sent', () => {
        expect(written('wss://x.test/chat', [])).toBe('wss://x.test/chat');
        expect(
            written('wss://x.test/chat', [
                { key: 'off', value: '1', enabled: false },
                { key: '', value: '', enabled: true },
            ]),
        ).toBe('wss://x.test/chat');
    });

    it('writes a value with no name and a name with no `=` as they are sent', () => {
        expect(
            written('wss://x.test/chat', [
                { key: 'wsdl', value: '', enabled: true, bare: true },
                { key: '', value: 'c', enabled: true },
            ]),
        ).toBe('wss://x.test/chat?wsdl&=c');
    });

    it('appends the rows that are sent after a question mark', () => {
        expect(
            written('wss://x.test/chat', [
                { key: 'room', value: '1', enabled: true },
                { key: 'user', value: 'ana', enabled: true },
            ]),
        ).toBe('wss://x.test/chat?room=1&user=ana');
    });

    it('goes on with an ampersand when the url already has a query', () => {
        expect(written('wss://x.test/chat?a=1', [{ key: 'b', value: '2', enabled: true }])).toBe(
            'wss://x.test/chat?a=1&b=2',
        );
    });

    it('writes a row as it is sent, encoded or as typed by the setting of the request', () => {
        const query = [{ key: 'q', value: 'x;y[1]', enabled: true }];

        expect(written('wss://x.test/chat', query)).toBe('wss://x.test/chat?q=x%3By%5B1%5D');
        expect(written('wss://x.test/chat', query, false)).toBe('wss://x.test/chat?q=x;y[1]');
    });
});
