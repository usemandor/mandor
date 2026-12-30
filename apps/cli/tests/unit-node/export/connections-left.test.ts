import { createConnection } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { exportFiles, type ExportAsk, type Exported } from '../../../src/export/export-files.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { EVERY, seedChat, targetOf } from '../support/export-seed.js';

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedChat(fixture);
});

afterEach(async () => {
    await fixture.stop();
});

async function exported(address: string, ask: Partial<ExportAsk> = {}): Promise<Exported> {
    return exportFiles(await targetOf(fixture, address), {
        ...EVERY,
        format: 'asyncapi',
        ...ask,
    });
}

async function connect(id: string, name: string, transport: 'websocket' | 'graphql') {
    await createConnection(fixture.realtimeRoot, 'chat', {
        id,
        name,
        transport,
        url: `wss://chat.test/${id}`,
        headers: [],
    });
}

describe('the connections a collection leaves behind', () => {
    it('names them, since the document comes out without their servers', async () => {
        const { connectionsLeft, files } = await exported('Chat/Events');

        expect(connectionsLeft).toEqual({ names: ['Live'] });
        expect(files[0]?.text).not.toContain('chat.test');
    });

    it('says nothing when one is named, or the whole workspace goes', async () => {
        expect((await exported('Chat/Events', { connections: ['Live'] })).connectionsLeft).toBe(
            undefined,
        );
        expect((await exported('Chat')).connectionsLeft).toBe(undefined);
    });

    it('says nothing for a format with no place for a connection beside a collection', async () => {
        expect((await exported('Chat/Events', { format: 'mandor' })).connectionsLeft).toBe(
            undefined,
        );
    });

    it('leaves out of the names the ones the format could not write anyway', async () => {
        await connect('feed', 'Feed', 'graphql');

        expect((await exported('Chat/Events')).connectionsLeft).toEqual({ names: ['Live'] });
    });

    it('gives the first names and how many more', async () => {
        for (let at = 0; at < 21; at += 1) {
            await connect(`room-${String(at)}`, `Room ${String(at)}`, 'websocket');
        }

        const { connectionsLeft } = await exported('Chat/Events');

        expect(connectionsLeft?.names).toHaveLength(20);
        expect(connectionsLeft?.more).toBe(2);
    });
});
