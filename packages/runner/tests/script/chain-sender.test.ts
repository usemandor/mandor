import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { MIB_BYTES } from '@mandor/schema';
import { runLimitsOf, SCRIPT_LIMITS } from '@mandor/script';
import { REDACTED } from '@mandor/vars';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { chainSenderOf } from '../../src/script/chain-sender.js';
import type { ScriptSender } from '../../src/script/run-on-worker.js';
import { forgetSessionSecrets, rememberSessionSecrets } from '../../src/secret/session-secrets.js';

const NEVER = new AbortController().signal;

let server: Server;
/** What the server answers with. */
let answer: string | Buffer;

beforeEach(async () => {
    server = createServer((_request, response) => {
        response.end(answer);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
});

afterEach(async () => {
    forgetSessionSecrets();
    server.closeAllConnections();
    server.close();
    await once(server, 'close');
});

function senderWith(scripts: Parameters<typeof chainSenderOf>[0]['scripts'] = {}): ScriptSender {
    return chainSenderOf({ networkFor: () => Promise.resolve({ tls: {} }), scripts });
}

async function replyOf(send: ScriptSender): Promise<unknown> {
    const { port } = server.address() as AddressInfo;
    const url = `http://127.0.0.1:${String(port)}`;

    return JSON.parse(await send(JSON.stringify({ url, method: 'GET', headers: [] }), NEVER));
}

describe('what answers the sendRequest of the scripts of a chain', () => {
    it('takes a body as large as the settings say when the chain starts', async () => {
        let maxBodyMb = 5;
        const scripts = { runLimits: () => runLimitsOf({ maxSeconds: 5, maxBodyMb }) };

        answer = Buffer.alloc(3 * MIB_BYTES, 'a');

        const roomy = senderWith(scripts);

        maxBodyMb = 2;

        await expect(replyOf(roomy)).resolves.toMatchObject({ ok: true, status: 200 });
        await expect(replyOf(senderWith(scripts))).resolves.toEqual({
            ok: false,
            message: 'the answer is larger than 2 MB',
        });
    });

    it('takes a body of the factory when nobody chose one', async () => {
        answer = Buffer.alloc(SCRIPT_LIMITS.payloadBytes + 1, 'a');

        await expect(replyOf(senderWith())).resolves.toMatchObject({ ok: false });
    });

    it('hides a secret the session learnt after the chain started', async () => {
        const send = senderWith();

        answer = 'token tok_abcdefgh';
        rememberSessionSecrets(['tok_abcdefgh']);

        await expect(replyOf(send)).resolves.toMatchObject({ text: `token ${REDACTED}` });
    });
});
