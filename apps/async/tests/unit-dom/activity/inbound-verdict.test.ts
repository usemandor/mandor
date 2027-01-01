import { failure, success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { loadSchemaChecker } from '@mandor/validate';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { registerInboundSchemas } from '../../../src/renderer/activity/inbound-schema.js';
import { inboundVerdictOf, judgeInbound } from '../../../src/renderer/activity/inbound-verdict.js';

const SCHEMA = '{"type": "object", "properties": {"id": {"type": "number"}}}';
const WRONG = '{"event": "pedidos", "id": "uno"}';
const RIGHT = '{"event": "pedidos", "id": 1}';

function recordOf(data: string, direction: 'in' | 'out' = 'in', event?: string) {
    return { at: 0, data, direction, ...(event === undefined ? {} : { event }) };
}

describe('judging the frames that arrive', () => {
    const offs: (() => void)[] = [];

    beforeAll(async () => {
        await loadSchemaChecker();
    });

    afterEach(() => {
        offs.splice(0).forEach((off) => {
            off();
        });
    });

    function provide(schema: string | undefined) {
        const schemaForChannel = vi.fn().mockResolvedValue(schema);

        offs.push(registerInboundSchemas({ schemaForChannel }));

        return schemaForChannel;
    }

    it('refuses what the schema of its channel refuses', async () => {
        const schemaForChannel = provide(SCHEMA);

        const { issues } = await judgeInbound({ id: 'a' }, recordOf(WRONG));

        expect(schemaForChannel).toHaveBeenCalledWith('pedidos', 'message');
        expect(issues.map((issue) => issue.path)).toEqual(['/id']);
    });

    it('asks for the schema of the event the transport named before the payload', async () => {
        const schemaForChannel = provide(SCHEMA);

        await judgeInbound({ id: 'b' }, recordOf(RIGHT, 'in', 'otro'));

        expect(schemaForChannel).toHaveBeenCalledWith('otro', 'socketio');
    });

    it('finds nothing wrong with a frame that fits', async () => {
        provide(SCHEMA);

        expect((await judgeInbound({ id: 'c' }, recordOf(RIGHT))).issues).toEqual([]);
    });

    it('judges nothing of a frame nested past what a document is read at', async () => {
        provide(SCHEMA);

        const deep = `{"event": "pedidos", "id": ${'['.repeat(3_000)}${']'.repeat(3_000)}}`;

        expect((await judgeInbound({ id: 'deep' }, recordOf(deep))).issues).toEqual([]);
    });

    /** Silence, never an invented warning: nobody to ask means nothing to refuse. */
    it('judges nothing while no one registered schemas', async () => {
        expect((await judgeInbound({ id: 'd' }, recordOf(WRONG))).issues).toEqual([]);
    });

    it('judges nothing when the channel has no schema or a blank one', async () => {
        provide(undefined);
        expect((await judgeInbound({ id: 'e' }, recordOf(WRONG))).issues).toEqual([]);

        provide('   ');
        expect((await judgeInbound({ id: 'f' }, recordOf(WRONG))).issues).toEqual([]);
    });

    it('judges nothing when no channel can be named', async () => {
        const schemaForChannel = provide(SCHEMA);

        expect((await judgeInbound({ id: 'g' }, recordOf('{"id": "uno"}'))).issues).toEqual([]);
        expect(schemaForChannel).not.toHaveBeenCalled();
    });

    it('judges a frame once and remembers the verdict for who opens it later', async () => {
        const schemaForChannel = provide(SCHEMA);
        const entry = { id: 'h' };

        expect(inboundVerdictOf(entry)).toBeUndefined();

        const first = await judgeInbound(entry, recordOf(WRONG));
        const second = await judgeInbound(entry, recordOf(WRONG));

        expect(second).toBe(first);
        expect(inboundVerdictOf(entry)).toBe(first);
        expect(schemaForChannel).toHaveBeenCalledTimes(1);
    });

    /** What the activity lets go of takes its verdict along: nothing is kept by the name alone. */
    it('keeps the verdict with the entry and not with its name', async () => {
        provide(SCHEMA);
        await judgeInbound({ id: 'i' }, recordOf(WRONG));

        expect(inboundVerdictOf({ id: 'i' })).toBeUndefined();
    });

    /** The activity keeps up to the most its setting allows: all of those keep their verdict. */
    it('keeps the verdict of an entry however many are judged after it', async () => {
        provide(SCHEMA);

        const first = { id: 'first' };
        const judged = await judgeInbound(first, recordOf(WRONG));

        for (let index = 0; index < 2_000; index += 1) {
            await judgeInbound({ id: `fill-${String(index)}` }, recordOf(RIGHT));
        }

        expect(inboundVerdictOf(first)).toBe(judged);
    });

    describe('a schema that calls models', () => {
        const CALLING = '{"$ref": "Order"}';

        // A workspace of its own for each case: what one read of its models stays in the window.
        let opened = 0;

        beforeEach(() => {
            opened += 1;
            shellStore.setState({ activeWorkspaceId: `judging-${String(opened)}` });
            provide(CALLING);
        });

        afterEach(() => {
            vi.restoreAllMocks();
            shellStore.getState().reset();
        });

        function diskHolds(schema: string) {
            return vi
                .spyOn(bridge.model, 'schemas')
                .mockResolvedValue(success([{ name: 'Order', schema }]));
        }

        it('judges by the model', async () => {
            diskHolds(SCHEMA);

            const verdict = await judgeInbound({ id: 'models' }, recordOf(WRONG));

            expect(verdict.issues.map((issue) => issue.path)).toEqual(['/id']);
            expect(verdict.unchecked).toEqual([]);
        });

        it('names the model it could not judge by, never a frame that fits', async () => {
            vi.spyOn(bridge.model, 'schemas').mockResolvedValue(success([]));

            const verdict = await judgeInbound({ id: 'missing' }, recordOf(RIGHT));

            expect(verdict.unchecked).toEqual([{ name: 'Order', why: 'missing' }]);
        });

        it('keeps nothing of a frame judged while the models could not be read', async () => {
            const entry = { id: 'unread' };

            vi.spyOn(bridge.model, 'schemas').mockResolvedValue(failure('fs-read', 'no'));
            expect(await judgeInbound(entry, recordOf(WRONG))).toEqual({
                issues: [],
                unchecked: [{ name: 'Order', why: 'unreadable' }],
            });
            expect(inboundVerdictOf(entry)).toBeUndefined();

            diskHolds(SCHEMA);

            expect((await judgeInbound(entry, recordOf(WRONG))).issues).toHaveLength(1);
        });

        it('keeps nothing of a frame whose workspace was left while it was judged', async () => {
            const entry = { id: 'left' };

            diskHolds(SCHEMA);

            const judging = judgeInbound(entry, recordOf(WRONG));

            shellStore.setState({ activeWorkspaceId: 'another' });
            await judging;

            expect(inboundVerdictOf(entry)).toBeUndefined();
        });
    });
});

describe('judging the replies of a call', () => {
    /** Its method types it: no message of the collection promises it anything. */
    it('asks no schema for one', async () => {
        const schemaForChannel = vi.fn().mockResolvedValue(SCHEMA);
        const off = registerInboundSchemas({ schemaForChannel });
        const grpc = { frame: 'message' as const, callId: 'c1', method: 'shop.Orders/Talk' };

        const { issues } = await judgeInbound({ id: 'call' }, { ...recordOf(WRONG), grpc });

        off();

        expect(schemaForChannel).not.toHaveBeenCalled();
        expect(issues).toEqual([]);
    });
});
