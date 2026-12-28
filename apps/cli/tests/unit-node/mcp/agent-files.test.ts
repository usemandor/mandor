import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import { grantLocalFile, itemFile } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { withoutAgentFiles } from '../../../src/mcp/agent-files.js';
import { type CliFixture, seedOrders, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.object({ id: z.string(), hash: z.string() });
const PHOTO = { key: 'photo', kind: 'file', value: '' };

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('request', seedOrders);

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData, { allow: { execute: true } });
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function upload(body: unknown): Record<string, unknown> {
    const url = '{{baseUrl}}/echo?step=upload';

    return { parent: 'payments/orders', name: 'Upload', method: 'POST', url, body };
}

async function created(body: unknown): Promise<z.infer<typeof WRITTEN>> {
    return session.json('create_request', upload(body), WRITTEN);
}

function pathOf(id: string): string {
    return id.replace(`${WORKSPACE}/`, '');
}

describe('the files of a request an agent writes', () => {
    it('are never chosen or named by it: a file field is made empty, with its id', async () => {
        const { id } = await created({ type: 'form', fields: [PHOTO] });
        const written = await readFile(itemFile(fixture.root, WORKSPACE, pathOf(id)), 'utf8');

        expect(written).toContain('id: photo#0');
        expect(
            await session.refusal(
                'create_request',
                upload({ type: 'form', fields: [{ ...PHOTO, value: 'data/tea.png' }] }),
            ),
        ).toContain('You do not choose files');
        expect(
            await session.refusal('create_request', upload({ type: 'binary', file: 'a.bin' })),
        ).toContain('You do not choose files');
    });

    it('are sent once the person chose them, and before that the field is named', async () => {
        const { id } = await created({ type: 'form', fields: [PHOTO] });
        const refused = await session.call('send_request', { id });

        expect(refused.text).toMatch(/no file is chosen for the field \W*photo/u);
        expect(refused.text).toContain('Ask the person to choose it in the app');
        expect(fixture.received).toEqual([]);

        const chosen = join(fixture.root, '..', 'secret-tea.txt');

        await writeFile(chosen, 'green tea');
        await grantLocalFile(fixture.root, {
            workspaceId: WORKSPACE,
            itemPath: pathOf(id),
            id: 'photo#0',
            path: chosen,
        });

        const sent = await session.call('send_request', { id });

        expect(fixture.received[0]?.body).toContain('green tea');
        expect(sent.text).not.toContain(basename(dirname(fixture.root)));
        expect(await readFile(itemFile(fixture.root, WORKSPACE, pathOf(id)), 'utf8')).not.toContain(
            'secret-tea',
        );
    });

    it('may keep the path an older version wrote, and no other', () => {
        const held = { body: { file: 'data/a.bin', type: 'binary' } };
        const same = withoutAgentFiles({ body: { file: 'data/a.bin', type: 'binary' } }, held);

        expect(same).toEqual({
            body: { file: 'data/a.bin', local: { id: 'body' }, type: 'binary' },
        });
        expect(() =>
            withoutAgentFiles({ body: { file: 'data/b.bin', type: 'binary' } }, held),
        ).toThrow('You do not choose files');
    });
});
