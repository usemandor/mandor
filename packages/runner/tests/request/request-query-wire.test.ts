import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startSendFixture, type SendFixture } from './support/send-fixture.js';

let fixture: SendFixture;

beforeEach(async () => {
    fixture = await startSendFixture(undefined, {
        variables: [{ name: 'escaped', value: 'a%20b', enabled: true, secret: false }],
    });
});

afterEach(async () => {
    await fixture.stop();
});

/** The raw target the server reads for the request last sent. */
function target(): string | undefined {
    return fixture.received.at(-1)?.url;
}

describe('the query a server receives', () => {
    it.each([
        ['an escape the row already carries', 'a%20b', 'a%20b'],
        ['a percent sign on its own', '100%', '100%25'],
        ['a percent sign before what is not a byte', '%ZZ', '%25ZZ'],
        ['a plus, as written', 'a+b', 'a+b'],
        ['a space', 'a b', 'a%20b'],
        ['an ampersand inside a value', 'x&y', 'x%26y'],
        ['a path, a host and a list as pasted', '/a/b:c@d,e', '/a/b:c@d,e'],
        ['the padding of a signature as pasted', 'abc==', 'abc=='],
        ['a url as a value', 'https://x.test/y?z=1', 'https://x.test/y?z=1'],
        ['what a server reads as a separator', 'a;b', 'a%3Bb'],
        ['the value of a variable that carries an escape', '{{escaped}}', 'a%20b'],
    ])('sends %s', async (_case, written, sent) => {
        await fixture.send({
            url: '{{baseUrl}}/x',
            query: [{ key: 'q', value: written, enabled: true }],
        });

        expect(target()).toBe(`/x?q=${sent}`);
    });

    it.each([true, false])(
        'sends a name with no equals sign, an empty value and a value with no name, encode %s',
        async (encodeUrl) => {
            await fixture.send({
                url: '{{baseUrl}}/x',
                query: [
                    { key: 'wsdl', value: '', bare: true, enabled: true },
                    { key: 'a', value: '', enabled: true },
                    { key: '', value: 'c', enabled: true },
                    { key: '', value: '', enabled: true },
                ],
                settings: { encodeUrl },
            });

            expect(target()).toBe('/x?wsdl&a=&=c');
        },
    );

    /** A credential is a value, not a piece of a url someone wrote: it arrives as it is. */
    it('sends an api key of the query literally', async () => {
        await fixture.send({
            url: '{{baseUrl}}/x',
            query: [{ key: 'q', value: 'a+b', enabled: true }],
            auth: { type: 'apikey', name: 'key', value: 'k+%20 1', in: 'query' },
        });

        expect(target()).toBe('/x?q=a+b&key=k%2B%2520+1');
    });
});

describe('the query a server receives with encoding off', () => {
    const settings = { encodeUrl: false };

    it.each([
        ['an escape, a lone percent and a separator', 'a%20b%;[1]', 'a%20b%;[1]'],
        ['what splits a query', 'x&y=z', 'x&y=z'],
        ['what a request cannot hold', 'a b"<é>#', 'a%20b%22%3C%C3%A9%3E%23'],
    ])('sends %s as typed', async (_case, written, sent) => {
        await fixture.send({
            url: '{{baseUrl}}/x',
            query: [{ key: 'q', value: written, enabled: true }],
            settings,
        });

        expect(target()).toBe(`/x?q=${sent}`);
    });

    it('still sends an api key of the query literally', async () => {
        await fixture.send({
            url: '{{baseUrl}}/x',
            auth: { type: 'apikey', name: 'key', value: 'k;&1', in: 'query' },
            settings,
        });

        expect(target()).toBe('/x?key=k%3B%261');
    });

    it('sends a path param as typed, its `#` aside', async () => {
        await fixture.send({
            url: '{{baseUrl}}/users/:id/x',
            pathParams: [{ key: 'id', value: 'a;b[1]%2F#c', enabled: true }],
            settings,
        });

        expect(target()).toBe('/users/a;b[1]%2F%23c/x');
    });
});
