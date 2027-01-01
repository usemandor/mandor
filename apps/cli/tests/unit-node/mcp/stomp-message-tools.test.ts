// The tools of `stomp-message-tools.ts`: what an agent sends is what the file of the message keeps.
import { parseCollectionItem } from '@mandor/schema';
import { itemFile, readHashed } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type ConnectionFixture, startConnectionFixture } from '../support/connection-fixture.js';

const HASHED = z.object({ id: z.string(), hash: z.string() });

let fixture: ConnectionFixture;

beforeEach(async () => {
    fixture = await startConnectionFixture();
});

afterEach(async () => {
    await fixture.stop();
});

async function bodyOf(id: string): Promise<unknown> {
    const file = itemFile(fixture.cli.realtimeRoot, 'chat', id.replace('chat/', ''));

    return (await readHashed(file, parseCollectionItem)).value.body;
}

describe('a STOMP message an agent registers', () => {
    it('is kept with its destination and headers, and loses what null takes away', async () => {
        const parent = await fixture.session.json(
            'create_collection',
            { workspace: 'Chat', name: 'Home' },
            z.object({ id: z.string() }),
        );
        const headers = [{ key: 'priority', value: '9', enabled: true }];
        const made = await fixture.session.json(
            'create_stomp_message',
            {
                parent: parent.id,
                name: 'on',
                destination: '/queue/lamp',
                receipt: false,
                headers,
            },
            HASHED,
        );

        expect(await bodyOf(made.id)).toMatchObject({
            destination: '/queue/lamp',
            receipt: false,
            headers,
        });

        await fixture.session.json(
            'update_stomp_message',
            { id: made.id, expectedHash: made.hash, receipt: null, headers: null },
            HASHED,
        );

        const body = await bodyOf(made.id);

        expect(body).toMatchObject({ destination: '/queue/lamp' });
        expect(body).not.toHaveProperty('receipt');
        expect(body).not.toHaveProperty('headers');
    });
});
