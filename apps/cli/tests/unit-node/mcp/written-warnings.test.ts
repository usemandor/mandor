import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.record(z.string(), z.unknown());

const SCHEMA = JSON.stringify({ type: 'object', required: ['status'] });

const NO_SCHEMA = JSON.stringify({ type: 'objetc' });

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('request', seedOrders);

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function creating(fields: Record<string, unknown>) {
    return session.json(
        'create_request',
        { parent: 'payments/orders', name: 'Read', url: '{{baseUrl}}/echo', ...fields },
        WRITTEN,
    );
}

describe('what a write says of what it wrote', () => {
    it('saves an example that does not meet its schema and says so', async () => {
        const written = await creating({
            examples: [
                {
                    name: 'ok',
                    status: '200',
                    contentType: 'application/json',
                    body: '{}',
                    schema: SCHEMA,
                },
            ],
        });

        expect(written['committed']).toBe(true);
        expect(written['exampleMismatches']).toEqual([
            {
                example: 'ok',
                differences: [expect.objectContaining({ field: '/status' })],
            },
        ]);
    });

    it('saves a schema that is none and says where and why', async () => {
        const written = await creating({ bodySchema: NO_SCHEMA });
        const [error] = z
            .array(z.object({ at: z.string(), error: z.string() }))
            .parse(written['schemaErrors']);

        expect(error?.at).toBe('/bodySchema');
        expect(error?.error).toContain('objetc');
    });

    it('says it again on an update that leaves it wrong, and nothing once it is right', async () => {
        const made = await creating({ bodySchema: NO_SCHEMA });
        const still = await session.json(
            'update_request',
            { id: made['id'], expectedHash: made['hash'], name: 'Read order' },
            WRITTEN,
        );
        const fixed = await session.json(
            'update_request',
            { id: made['id'], expectedHash: still['hash'], bodySchema: SCHEMA },
            WRITTEN,
        );

        expect(still).toHaveProperty('schemaErrors');
        expect(Object.keys(fixed).sort()).toEqual(['committed', 'hash', 'id', 'name']);
    });
});
