import { createHash } from 'node:crypto';
import http, { type IncomingMessage } from 'node:http';
import http2 from 'node:http2';
import { readFileSync } from 'node:fs';
import type { AddressInfo, Server } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

import { sendRequest } from '../../src/send/send-request.js';
import { request } from '../support/cookie-fixtures.js';

/** The pair and the realm a server knows, as the bytes it hashes: it never reads them as text. */
type Account = { user: Buffer; password: Buffer; realm: Buffer };

type Answered = {
    statusCode: number;
    setHeader(name: string, value: string): unknown;
    end(): unknown;
};

let server: Server | undefined;

afterEach(async () => {
    await new Promise<void>((resolve) => {
        server?.close(() => {
            resolve();
        });
    });
    server = undefined;
});

function md5(...parts: (Buffer | string)[]): string {
    return createHash('md5')
        .update(Buffer.concat(parts.map((part) => Buffer.from(part))))
        .digest('hex');
}

/** A parameter of the header, one char per byte, as Node hands headers over. */
function parameter(header: string, name: string): Buffer {
    const found = new RegExp(`[ ,]${name}="?([^",]*)`).exec(header)?.[1] ?? '';

    return Buffer.from(found, 'latin1');
}

function accepts(header: string, account: Account): boolean {
    const { user, password, realm } = account;
    const key = md5(user, ':', realm, ':', password);
    const target = md5('GET:', parameter(header, 'uri'));
    const expected = md5(
        key,
        ':n:',
        parameter(header, 'nc'),
        ':',
        parameter(header, 'cnonce'),
        ':auth:',
        target,
    );

    return (
        parameter(header, 'username').equals(user) &&
        parameter(header, 'realm').equals(realm) &&
        parameter(header, 'response').toString() === expected
    );
}

function answer(account: Account) {
    return (asked: Pick<IncomingMessage, 'headers'>, response: Answered): void => {
        const header = asked.headers.authorization ?? '';

        response.statusCode = accepts(header, account) ? 200 : 401;
        response.setHeader(
            'www-authenticate',
            `Digest realm="${account.realm.toString('latin1')}", nonce="n", qop="auth"`,
        );
        response.end();
    };
}

function pem(name: string): string {
    const folder = fileURLToPath(new URL('../support/tls/', import.meta.url));

    return readFileSync(join(folder, name), 'utf8');
}

const SERVERS = {
    'HTTP/1.1': {
        scheme: 'http',
        start: (account: Account): Server => http.createServer(answer(account)),
    },
    'HTTP/2': {
        scheme: 'https',
        start: (account: Account): Server =>
            http2.createSecureServer(
                { key: pem('key.pem'), cert: pem('cert.pem') },
                answer(account),
            ),
    },
};

async function statusOf(
    protocol: keyof typeof SERVERS,
    account: Account,
    auth: { username: string; password: string },
): Promise<number> {
    const { scheme, start } = SERVERS[protocol];
    const started = start(account);

    server = started;
    await new Promise<void>((resolve) => {
        started.listen(0, '127.0.0.1', resolve);
    });

    const { port } = started.address() as AddressInfo;
    const url = `${scheme}://127.0.0.1:${String(port)}/x`;
    const response = await sendRequest(
        request(url, { auth: { scheme: 'digest', ...auth } }),
        new AbortController().signal,
    );

    return response.status;
}

const CASES = [
    ['plain ASCII', 'jose', 'clave', Buffer.from('zona')],
    ['an accented username', 'jos\u00e9', 'clave', Buffer.from('zona')],
    ['a username outside latin1', '\u65e5\u672c', 'clave', Buffer.from('zona')],
    ['an accented password', 'jose', 'contrase\u00f1a', Buffer.from('zona')],
    ['a realm sent in UTF-8', 'jose', 'clave', Buffer.from('Administraci\u00f3n')],
    ['a realm sent in latin1', 'jose', 'clave', Buffer.from('Administraci\u00f3n', 'latin1')],
] as const;

describe.each(['HTTP/1.1', 'HTTP/2'] as const)('Digest over %s, by the bytes', (protocol) => {
    it.each(CASES)('is let in with %s', async (_what, username, password, realm) => {
        const account = { user: Buffer.from(username), password: Buffer.from(password), realm };

        await expect(statusOf(protocol, account, { username, password })).resolves.toBe(200);
    });
});
