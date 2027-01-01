import { describe, expect, it } from 'vitest';

import { wsSendRequestSchema } from '../../src/index.js';

describe('ws:send payload', () => {
    /** The renderer never resolves: what travels is the template and where to resolve it. */
    it('accepts a template with the workspace it belongs to', () => {
        const request = {
            connectionId: 'gateway',
            workspaceId: 'payments',
            template: '{ "id": "{{pedidoId}}" }',
            origin: 'Pedido creado',
            itemPath: 'pedidos/creado',
        };

        expect(wsSendRequestSchema.parse(request)).toEqual(request);
    });

    it('accepts a frame nobody wrote in the collection', () => {
        const parsed = wsSendRequestSchema.parse({
            connectionId: 'gateway',
            workspaceId: 'payments',
            template: 'hola',
            origin: null,
            itemPath: null,
        });

        expect(parsed.origin).toBeNull();
    });

    /** The file of the message has no ceiling, so neither has the schema written in it. */
    it('accepts a payload schema of any length', () => {
        const parsed = wsSendRequestSchema.parse({
            connectionId: 'gateway',
            workspaceId: 'payments',
            template: '{}',
            schema: 'a'.repeat(65_537),
            origin: null,
            itemPath: null,
        });

        expect(parsed.schema).toHaveLength(65_537);
    });

    /** The wire is text: a transport of typed arguments needs to be told what the text spells. */
    it('accepts the mark of a payload that was written as JSON', () => {
        const request = {
            connectionId: 'gateway',
            workspaceId: 'payments',
            template: '{ "id": 1 }',
            origin: null,
            itemPath: null,
            asJson: true,
        };

        expect(wsSendRequestSchema.parse(request)).toEqual(request);
        expect(wsSendRequestSchema.safeParse({ ...request, asJson: 'yes' }).success).toBe(false);
    });

    /** Resolved text from the renderer would put a secret where main never chose to. */
    it('rejects a payload that carries resolved data instead of a template', () => {
        const result = wsSendRequestSchema.safeParse({
            connectionId: 'gateway',
            workspaceId: 'payments',
            data: 'hola',
            origin: null,
        });

        expect(result.success).toBe(false);
    });

    it('accepts asking a STOMP server for a receipt', () => {
        const request = {
            connectionId: 'gateway',
            workspaceId: 'payments',
            template: 'x',
            origin: null,
            itemPath: null,
            event: '/queue/a',
            delivery: { receipt: true },
        };

        expect(wsSendRequestSchema.parse(request)).toEqual(request);
    });
});
