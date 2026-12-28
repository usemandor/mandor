import { rm } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resolveRequest } from '../../src/request/resolve-request.js';
import {
    direct,
    line,
    placeOf,
    repoWithEnvironment,
    sendInput,
} from './support/resolve-fixture.js';

let root: string;

beforeEach(async () => {
    root = await repoWithEnvironment();
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function place(secret: string | null = null) {
    return placeOf(root, secret);
}

const input = sendInput;

describe('resolving the body and the settings of a request', () => {
    it('resolves the body, field by field', async () => {
        const json = await resolveRequest(
            place(),
            input({ url: 'http://a.test/', body: { type: 'json', content: '{"p":{{page}}}' } }),
            direct(),
        );
        const form = await resolveRequest(
            place(),
            input({
                url: 'http://a.test/',
                body: {
                    type: 'form',
                    fields: [
                        { ...line('n', '{{page}}'), kind: 'text', contentType: 'v{{page}}/json' },
                        { ...line('f', 'a/{{page}}.bin'), kind: 'file' },
                        { ...line('c', ''), kind: 'file', local: { id: 'f1' } },
                    ],
                },
            }),
            direct(),
        );

        expect(json).toMatchObject({ value: { body: { type: 'json', content: '{"p":2}' } } });
        expect(form).toMatchObject({
            value: {
                body: {
                    type: 'form',
                    fields: [
                        { key: 'n', value: '2', kind: 'text', contentType: 'v2/json' },
                        { key: 'f', value: 'a/2.bin', kind: 'file' },
                        { key: 'c', value: '', kind: 'file', local: { id: 'f1' } },
                    ],
                },
            },
        });
    });

    /** The index of a row is the one the person sees, so a row switched off does not shift the next. */
    it('resolves an urlencoded body by the rows that are sent', async () => {
        const result = await resolveRequest(
            place(),
            input({
                url: 'http://a.test/',
                body: {
                    type: 'urlencoded',
                    fields: [line('off', '1', false), line('{{page}}', 'p={{page}}')],
                },
            }),
            direct(),
        );

        expect(result).toMatchObject({
            value: { body: { type: 'urlencoded', fields: [['2', 'p=2']] } },
        });
    });

    it('turns the settings of the request into what the transport asks for', async () => {
        const result = await resolveRequest(
            place(),
            input({
                url: 'http://a.test/',
                settings: {
                    timeoutMs: 4000,
                    followRedirects: false,
                    maxRedirects: 3,
                    validateTls: false,
                },
            }),
            direct(),
        );

        expect(result).toMatchObject({
            value: {
                timeouts: { connectMs: 4000, totalMs: 4000 },
                redirects: { follow: false, max: 3 },
                tls: { verify: false },
            },
        });
    });

    it('never waits more than ten seconds to connect', async () => {
        const result = await resolveRequest(
            place(),
            input({
                url: 'http://a.test/',
                settings: {
                    timeoutMs: 60000,
                    followRedirects: true,
                    maxRedirects: 5,
                    validateTls: true,
                },
            }),
            direct(),
        );

        expect(result).toMatchObject({ value: { timeouts: { connectMs: 10000, totalMs: 60000 } } });
    });
});
