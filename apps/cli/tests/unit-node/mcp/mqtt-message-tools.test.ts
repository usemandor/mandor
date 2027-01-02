// The tools of `mqtt-message-tools.ts`: what an agent sends is what the file of the message keeps.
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

describe('an MQTT message an agent registers', () => {
    it('is kept with its topic and delivery, and loses what null takes away', async () => {
        const parent = await fixture.session.json(
            'create_collection',
            { workspace: 'Chat', name: 'Home' },
            z.object({ id: z.string() }),
        );
        const properties = { contentType: 'text/plain', messageExpirySeconds: 60 };
        const made = await fixture.session.json(
            'create_mqtt_message',
            { parent: parent.id, name: 'on', topic: 'room/lamp', qos: 2, retain: true, properties },
            HASHED,
        );

        expect(await bodyOf(made.id)).toMatchObject({
            topic: 'room/lamp',
            qos: 2,
            retain: true,
            properties,
        });

        await fixture.session.json(
            'update_mqtt_message',
            { id: made.id, expectedHash: made.hash, retain: null, properties: null },
            HASHED,
        );

        const body = await bodyOf(made.id);

        expect(body).toMatchObject({ topic: 'room/lamp', qos: 2 });
        expect(body).not.toHaveProperty('properties');
    });
});
