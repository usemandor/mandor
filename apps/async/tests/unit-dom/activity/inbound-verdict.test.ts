import { success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { loadSchemaChecker } from '@mandor/validate';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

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

        const issues = await judgeInbound({ id: 'a' }, recordOf(WRONG));

        expect(schemaForChannel).toHaveBeenCalledWith('pedidos', false);
        expect(issues.map((issue) => issue.path)).toEqual(['/id']);
    });

    it('asks for the schema of the event the transport named before the payload', async () => {
        const schemaForChannel = provide(SCHEMA);

        await judgeInbound({ id: 'b' }, recordOf(RIGHT, 'in', 'otro'));

        expect(schemaForChannel).toHaveBeenCalledWith('otro', true);
    });

    it('finds nothing wrong with a frame that fits', async () => {
        provide(SCHEMA);

        expect(await judgeInbound({ id: 'c' }, recordOf(RIGHT))).toEqual([]);
    });

    it('judges nothing of a frame nested past what a document is read at', async () => {
        provide(SCHEMA);

        const deep = `{"event": "pedidos", "id": ${'['.repeat(3_000)}${']'.repeat(3_000)}}`;

        expect(await judgeInbound({ id: 'deep' }, recordOf(deep))).toEqual([]);
    });

    /** Silence, never an invented warning: nobody to ask means nothing to refuse. */
    it('judges nothing while no one registered schemas', async () => {
        expect(await judgeInbound({ id: 'd' }, recordOf(WRONG))).toEqual([]);
    });

    it('judges nothing when the channel has no schema or a blank one', async () => {
        provide(undefined);
        expect(await judgeInbound({ id: 'e' }, recordOf(WRONG))).toEqual([]);

        provide('   ');
        expect(await judgeInbound({ id: 'f' }, recordOf(WRONG))).toEqual([]);
    });

    it('judges nothing when no channel can be named', async () => {
        const schemaForChannel = provide(SCHEMA);

        expect(await judgeInbound({ id: 'g' }, recordOf('{"id": "uno"}'))).toEqual([]);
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

    it('judges by the models the schema of the channel calls', async () => {
        shellStore.setState({ activeWorkspaceId: 'judging' });
        vi.spyOn(bridge.model, 'schemas').mockResolvedValue(
            success([{ name: 'Order', schema: SCHEMA }]),
        );
        provide('{"$ref": "Order"}');

        const issues = await judgeInbound({ id: 'models' }, recordOf(WRONG));

        expect(issues.map((issue) => issue.path)).toEqual(['/id']);
        shellStore.getState().reset();
    });
});
