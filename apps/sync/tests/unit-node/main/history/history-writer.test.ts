import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { forgetSecrets } from '@mandor/host/testing';
import { REDACTED } from '@mandor/vars';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { historyEntryOf } from '../../../../src/main/history/history-entry-of.js';
import { recordHistory } from '../../../../src/main/history/history-writer.js';
import { encodingOf, rememberSessionSecrets } from '@mandor/runner';
import { bodyTextOf, historyEntrySchema } from '@mandor/schema';
import { cutSendOf, idOf, responseOf, sendOf } from './history-fixture.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-history-writer-'));
});

afterEach(async () => {
    forgetSecrets();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('writing the history of a send', () => {
    it('writes one file per send, named by its time and its id', async () => {
        await recordHistory(root, await historyEntryOf(root, sendOf(root, 1)));
        await recordHistory(root, await historyEntryOf(root, sendOf(root, 2)));

        const names = await readdir(join(root, '.mandor', 'history', 'pagos'));

        expect(names.sort()).toEqual([
            `20260901T000001000Z-${idOf(1)}.json`,
            `20260901T000002000Z-${idOf(2)}.json`,
        ]);
    });

    /** In UTF-16 no search of what crossed finds it: it is hidden in the text the body reads as. */
    it('hides a secret in what arrived of a response that was cut', async () => {
        rememberSessionSecrets(['tok_cut_secret_value']);

        const bytes = Buffer.from('tok_cut_secret_value', 'utf16le');
        const response = responseOf({ kind: 'inline', ...encodingOf(bytes) }, [
            ['content-type', 'text/plain; charset=utf-16le'],
        ]);
        const send = cutSendOf(root, 1, 'request-closed', response);

        await recordHistory(root, await historyEntryOf(root, send));

        const [name] = await readdir(join(root, '.mandor', 'history', 'pagos'));
        const written = await readFile(join(root, '.mandor', 'history', 'pagos', name ?? ''));
        const entry = historyEntrySchema.parse(JSON.parse(written.toString('utf8')));
        const kept = entry.outcome.response;

        expect(bodyTextOf({ body: kept?.body ?? null, headers: kept?.headers ?? [] })).toBe(
            REDACTED,
        );
    });

    /** A secret was resolved into the request, so it is in the entry: the file must not have it. */
    it('hides a secret of the session before the entry reaches the disk', async () => {
        rememberSessionSecrets(['tok_disk_secret_value']);

        const entry = await historyEntryOf(
            root,
            sendOf(root, 1, { headers: [['Authorization', 'Bearer tok_disk_secret_value']] }),
        );

        await recordHistory(root, entry);

        const [name] = await readdir(join(root, '.mandor', 'history', 'pagos'));
        const text = await readFile(join(root, '.mandor', 'history', 'pagos', name ?? ''), 'utf8');

        expect(text).toContain(`Bearer ${REDACTED}`);
        expect(text).not.toContain('tok_disk_secret_value');
    });
});

describe('the history of a body in another charset than utf-8', () => {
    /** Its bytes spell the secret in a way only the decoded text shows. */
    it.each([
        ['utf-16le', 'utf16le'],
        ['iso-8859-1', 'latin1'],
    ] as const)('keeps no secret of one in %s, sent or received', async (charset, encoding) => {
        const secret = 'tok_disk_secret_value';

        rememberSessionSecrets([secret]);

        const bytes = Buffer.from(`año ${secret}`, encoding);
        const type: [string, string][] = [['content-type', `text/plain; charset=${charset}`]];
        const response = responseOf({ kind: 'inline', ...encodingOf(bytes) }, type);

        await recordHistory(
            root,
            await historyEntryOf(root, sendOf(root, 1, { bytes, headers: type, response })),
        );

        const [name] = await readdir(join(root, '.mandor', 'history', 'pagos'));
        const file = await readFile(join(root, '.mandor', 'history', 'pagos', name ?? ''), 'utf8');
        const entry = historyEntrySchema.parse(JSON.parse(file));
        const kept = entry.outcome.kind === 'response' ? entry.outcome.response : null;
        const told = { body: `año ${REDACTED}`, type: 'text/plain; charset=utf-8' };

        expect(bodyTextOf({ body: entry.request.body, headers: entry.request.headers })).toBe(
            told.body,
        );
        expect(bodyTextOf({ body: kept?.body ?? null, headers: kept?.headers ?? [] })).toBe(
            told.body,
        );
        expect(kept?.headers).toEqual([['content-type', told.type]]);
    });
});
