import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createEnvironment } from '@mandor/schema';
import {
    createWorkspace,
    writeRepoTree,
    writeActiveEnvironments,
    writeEnvironment,
    writeGlobals,
} from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resolveWsSend } from '../../src/socket/resolve-ws-send.js';

let root: string;

const SCHEMA =
    '{"properties":{"id":{"type":"number"}},"required":["id"],"additionalProperties":false}';

/**
 * A recursive reference to itself is not seen before the checker runs out of stack, and each level
 * under it is stack the checker spends without a slow turn of the loop.
 */
const NEVER_ENDS = `{"$schema":"https://json-schema.org/draft/2019-09/schema","allOf":[${'{"allOf":['.repeat(20)}{"$recursiveRef":"#"}${']}'.repeat(20)}]}`;

/** The socket opened against the environment `local`, with its secrets on. */
const LOCAL = { environmentId: 'local', secretsOff: null } as const;

function place() {
    return { root, repo: 'local', readSecret: () => Promise.resolve('') };
}

type Send = Parameters<typeof resolveWsSend>[1];

function sendOf(changes: Partial<Send>): Send {
    return {
        connectionId: 'echo',
        workspaceId: 'payments',
        template: '{"id": 7}',
        origin: 'Order created',
        itemPath: null,
        ...changes,
    };
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-resolve-ws-send-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'async' });
    await writeEnvironment(
        root,
        'payments',
        createEnvironment({
            id: 'local',
            name: 'Local',
            variables: [
                { name: 'server', value: 'web', enabled: true, secret: false },
                { name: 'id', value: '99', enabled: true, secret: false },
            ],
        }),
    );
    await writeActiveEnvironments(root, { payments: 'local' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('a send of a message', () => {
    it('sends the resolved message exactly as it was written', async () => {
        const sent = await resolveWsSend(place(), sendOf({}), LOCAL);

        expect(sent.data).toBe('{"id": 7}');
    });

    it('sends text that is not JSON as it is', async () => {
        const sent = await resolveWsSend(place(), sendOf({ template: 'ping' }), LOCAL);

        expect(sent.data).toBe('ping');
    });

    it('leaves unmarked the message that meets its schema', async () => {
        const sent = await resolveWsSend(place(), sendOf({ schema: SCHEMA }), LOCAL);

        expect(sent.schemaUnmet).toBeUndefined();
    });

    it('marks the message that breaks its schema', async () => {
        const sent = await resolveWsSend(
            place(),
            sendOf({ schema: SCHEMA, template: '{"no": 1}' }),
            LOCAL,
        );

        expect(sent.schemaUnmet).toBe(true);
    });

    it.each([
        { schema: SCHEMA, template: 'ping' },
        { schema: '{"type":', template: '{"no": 1}' },
        { schema: '  ', template: '{"no": 1}' },
    ])('marks nothing when it cannot judge $template against $schema', async (written) => {
        const sent = await resolveWsSend(place(), sendOf(written), LOCAL);

        expect(sent.schemaUnmet).toBeUndefined();
    });

    it.each([
        ['nests too deep', '{"type":"array"}', `${'['.repeat(101)}${']'.repeat(101)}`],
        ['the checker fails on', NEVER_ENDS, '{}'],
    ])('says a message that %s was not checked', async (_, schema, template) => {
        const sent = await resolveWsSend(place(), sendOf({ schema, template }), LOCAL);

        expect(sent.schemaUnchecked).toBe(true);
        expect(sent.schemaUnmet).toBeUndefined();
    });

    it('says no origin for a message that came from no item', async () => {
        const sent = await resolveWsSend(place(), sendOf({ origin: null }), LOCAL);

        expect(sent.origin).toBeUndefined();
    });
});

describe('a send of a message written as JSON', () => {
    /** The transport reads the text only once the variables are in it: a value is a JSON value. */
    it('carries the mark, and the text with its variables already resolved', async () => {
        const sent = await resolveWsSend(
            place(),
            sendOf({ template: '{"id": {{id}}, "server": "{{server}}"}', asJson: true }),
            LOCAL,
        );

        expect(sent.json).toBe(true);
        expect(sent.data).toBe('{"id": 99, "server": "web"}');
    });

    it('leaves the mark off a message that was not', async () => {
        const sent = await resolveWsSend(place(), sendOf({ template: '{"id": 7}' }), LOCAL);

        expect(sent).not.toHaveProperty('json');
    });
});

describe('a send against the globals of the origin', () => {
    function messageOf(template: string) {
        return resolveWsSend(place(), sendOf({ template }), LOCAL);
    }

    it('resolves a name only the globals declare', async () => {
        await writeGlobals(root, {
            variables: [{ name: 'tenant', value: 'acme', enabled: true, secret: false }],
        });

        expect((await messageOf('{{tenant}}')).data).toBe('acme');
    });

    it('lets the environment win when both declare the name', async () => {
        await writeGlobals(root, {
            variables: [{ name: 'id', value: 'from-workspace', enabled: true, secret: false }],
        });

        expect((await messageOf('{{id}}')).data).toBe('99');
    });

    it('leaves the placeholder when nobody declares the name', async () => {
        expect((await messageOf('{{tenant}}')).data).toBe('{{tenant}}');
    });
});

describe('a send of an item loaded from a folder', () => {
    beforeEach(async () => {
        const folder = join(root, 'workspaces', 'payments', 'collections', 'orders', 'today');

        await mkdir(folder, { recursive: true });
        await writeFile(
            join(folder, 'folder.yaml'),
            'name: Today\nvariables:\n  - name: server\n    value: carpeta\n    enabled: true\n    secret: false\n',
            'utf8',
        );
    });

    it('resolves with the values of its folder, which override the environment', async () => {
        const sent = await resolveWsSend(
            place(),
            sendOf({ template: '{{server}}', itemPath: 'orders/today/created' }),
            LOCAL,
        );

        expect(sent.data).toBe('carpeta');
    });

    it('resolves free text against the environment alone', async () => {
        const sent = await resolveWsSend(place(), sendOf({ template: '{{server}}' }), LOCAL);

        expect(sent.data).toBe('web');
    });
});

describe('a send through a socket that lives with its secrets off', () => {
    beforeEach(async () => {
        await writeEnvironment(
            root,
            'payments',
            createEnvironment({
                id: 'local',
                name: 'Local',
                variables: [
                    { name: 'server', value: 'web', enabled: true, secret: false },
                    { name: 'token', value: '', enabled: true, secret: true },
                ],
            }),
        );
    });

    function keeping() {
        return {
            ...place(),
            readSecret: (key: string) =>
                Promise.resolve(key === 'local/payments/local/token' ? 'tok_abcdefgh' : null),
        };
    }

    it('resolves the secret when the socket keeps them on', async () => {
        const sent = await resolveWsSend(keeping(), sendOf({ template: '{{token}}' }), LOCAL);

        expect(sent.data).toBe('tok_abcdefgh');
    });

    it('leaves the secret of the message literal, and resolves the rest', async () => {
        const sent = await resolveWsSend(
            keeping(),
            sendOf({ template: '{"t": "{{token}}", "s": "{{server}}"}' }),
            { environmentId: 'local', secretsOff: 'destination' },
        );

        expect(sent.data).toBe('{"t": "{{token}}", "s": "web"}');
    });

    it('says of each name why the socket itself lives with them off', async () => {
        const sent = await resolveWsSend(keeping(), sendOf({ template: '{{token}}' }), {
            environmentId: 'local',
            secretsOff: 'polling',
            offCause: 'polling',
        });

        expect(sent.withheldCauses).toEqual({ token: 'polling' });
    });
});

describe('resolveWsSend of a publish', () => {
    it('resolves the topic and the properties with the payload', async () => {
        const request = await resolveWsSend(
            place(),
            sendOf({
                template: '{{id}}',
                event: 'orders/{{id}}',
                delivery: { qos: 1, properties: { responseTopic: 'reply/{{server}}' } },
            }),
            LOCAL,
        );

        expect(request).toMatchObject({
            data: '99',
            event: 'orders/99',
            delivery: { qos: 1, properties: { responseTopic: 'reply/web' } },
            expectAck: { timeoutMs: 30_000 },
        });
    });

    it('fills nothing into a topic a broker named', async () => {
        const request = await resolveWsSend(
            place(),
            sendOf({ event: 'a/{{id}}', literalEvent: true, delivery: { qos: 1 } }),
            LOCAL,
        );

        expect(request.event).toBe('a/{{id}}');
    });

    it('waits for no confirmation of a publish at QoS 0', async () => {
        const request = await resolveWsSend(
            place(),
            sendOf({ event: 'orders', delivery: { qos: 0 } }),
            LOCAL,
        );

        expect(request.expectAck).toBeUndefined();
    });

    it('leaves the event of another transport as written', async () => {
        const request = await resolveWsSend(place(), sendOf({ event: 'room:{{id}}' }), LOCAL);

        expect(request.event).toBe('room:{{id}}');
        expect(request.delivery).toBeUndefined();
    });
});
