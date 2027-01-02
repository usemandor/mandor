// The tools of `grpc-message-tools.ts`: what an agent sends is what the file of the message keeps.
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

describe('a gRPC message an agent registers', () => {
    it('is kept with its method and its JSON, and loses what null takes away', async () => {
        const parent = await fixture.session.json(
            'create_collection',
            { workspace: 'Chat', name: 'Service' },
            z.object({ id: z.string() }),
        );
        const made = await fixture.session.json(
            'create_grpc_message',
            {
                parent: parent.id,
                name: 'greet',
                method: 'helloworld.Greeter/SayHello',
                payload: { name: 'Ada' },
                description: 'Says hello.',
            },
            HASHED,
        );

        expect(await bodyOf(made.id)).toMatchObject({
            method: 'helloworld.Greeter/SayHello',
            payload: '{\n  "name": "Ada"\n}',
            description: 'Says hello.',
        });

        await fixture.session.json(
            'update_grpc_message',
            { id: made.id, expectedHash: made.hash, method: null, description: null },
            HASHED,
        );

        const body = await bodyOf(made.id);

        expect(body).toMatchObject({ payload: '{\n  "name": "Ada"\n}' });
        expect(body).not.toHaveProperty('method');
        expect(body).not.toHaveProperty('description');
    });
});
