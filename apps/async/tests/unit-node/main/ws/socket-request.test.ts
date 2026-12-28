import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ToldAt } from '@mandor/host';
import { closeRepo, openRepo } from '@mandor/host/testing';
import { writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { socketRequestOf } from '../../../../src/main/ws/socket-request.js';

const CONTRACT = z.object({ connectionId: z.string() }).strict();

const ADDRESSED = z
    .object({ connectionId: z.string(), template: z.object({ url: z.string().startsWith('ws') }) })
    .strict();
const URL_REFUSED: ToldAt = { path: ['template', 'url'], code: 'ws-url-scheme' };

let root: string;

function read(raw: unknown) {
    return socketRequestOf(CONTRACT, raw, () => Promise.resolve('kept'));
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-socket-request-'));
    await writeRepoTree(root, 'Demo');
});

afterEach(async () => {
    closeRepo();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('reading what a window asked of a socket', () => {
    it('places the request in the repo that is open', async () => {
        openRepo(root);

        const request = read({ connectionId: 'echo' });

        expect(request).toMatchObject({
            ok: true,
            value: { data: { connectionId: 'echo' }, place: { root } },
        });
        await expect(
            request.ok ? request.value.place.readSecret('any') : Promise.resolve(''),
        ).resolves.toBe('kept');
    });

    it('refuses what is not the contract before looking at the repo', () => {
        openRepo(root);

        expect(read({ connectionId: 7 })).toMatchObject({
            ok: false,
            error: { code: 'bad-request' },
        });
    });

    it('refuses a request that arrives with no repo open', () => {
        expect(read({ connectionId: 'echo' })).toMatchObject({ ok: false });
    });

    describe('a place of the request that is told with a code of its own', () => {
        function readAddressed(raw: unknown, told?: readonly ToldAt[]) {
            return socketRequestOf(ADDRESSED, raw, () => Promise.resolve('kept'), told);
        }

        beforeEach(() => {
            openRepo(root);
        });

        it('tells a refusal found there with that code, and keeps the contract text', () => {
            const refused = readAddressed(
                { connectionId: 'echo', template: { url: 'http://echo.example' } },
                [URL_REFUSED],
            );

            expect(refused).toMatchObject({ ok: false, error: { code: 'ws-url-scheme' } });
            expect(refused.ok ? undefined : refused.error.message).toContain('url');
        });

        it('tells a refusal found anywhere else as a bad request', () => {
            expect(
                readAddressed({ connectionId: 7, template: { url: 'ws://echo.example' } }, [
                    URL_REFUSED,
                ]),
            ).toMatchObject({ ok: false, error: { code: 'bad-request' } });
        });

        /** One place can be at fault for more than one reason: each is told by what the contract said. */
        it('tells a place by the first of its codes whose words the contract said', () => {
            const unreadable: ToldAt = {
                path: ['template', 'url'],
                message: 'Invalid string: must start with "ws"',
                code: 'ws-url-invalid',
            };
            const raw = { connectionId: 'echo', template: { url: 'http://echo.example' } };

            expect(readAddressed(raw, [unreadable, URL_REFUSED])).toMatchObject({
                ok: false,
                error: { code: 'ws-url-invalid' },
            });
            expect(
                readAddressed(raw, [{ ...unreadable, message: 'something else' }, URL_REFUSED]),
            ).toMatchObject({ ok: false, error: { code: 'ws-url-scheme' } });
        });

        it('tells every refusal as a bad request when no place is named', () => {
            expect(
                readAddressed({ connectionId: 'echo', template: { url: 'http://echo.example' } }),
            ).toMatchObject({ ok: false, error: { code: 'bad-request' } });
        });
    });
});
