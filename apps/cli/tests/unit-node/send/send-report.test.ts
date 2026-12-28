import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { testIo } from '../support/test-io.js';

let server: Server;
let origin: string;

beforeAll(async () => {
    server = createServer((request, response) => {
        const big = request.url === '/big';

        response.writeHead(200, {
            'content-type': big ? 'text/plain' : 'application/octet-stream',
        });
        response.end(big ? Buffer.alloc(17 * 1024 * 1024, 'x') : Buffer.from([0, 1, 255]));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});

afterAll(() => new Promise((resolve) => server.close(resolve)));

describe('the report of a send whose body is no text', () => {
    it('says how to get it, in a terminal and in json', async () => {
        const text = testIo(['send', origin]);
        const json = testIo(['send', '--json', origin]);

        await expect(runMandor(text.io)).resolves.toBe(0);
        await expect(runMandor(json.io)).resolves.toBe(0);
        expect(text.out.text()).toContain('3 bytes, not text:');
        expect(text.out.text()).toContain('--out <file>');
        expect(JSON.parse(json.out.text())).toMatchObject({
            body: { omitted: 'binary', bytes: 3 },
        });
    });

    it('says when it is too large to show', async () => {
        const text = testIo(['send', `${origin}/big`]);

        await expect(runMandor(text.io)).resolves.toBe(0);
        expect(text.out.text()).toContain('17825792 bytes, too large to show:');
    });
});
