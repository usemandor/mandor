// How often a model call is resolved outside a component: once per schema and models in force.

import { success } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { resolvedSchema } from '@mandor/validate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { calledSchema } from '../src/index.js';
import { modelsStore } from '../src/models-store.js';
import { openWorkspace } from './support/model-tree.js';

vi.mock('@mandor/validate', { spy: true });

const ORDER = '{"type":"object","required":["lines"]}';

function calling(title: number): string {
    return `{"title": "${String(title)}", "$ref": "Order"}`;
}

/** Judges one frame after another, as a connection that receives does. */
async function judge(times: number, schema: (at: number) => string): Promise<void> {
    for (let at = 0; at < times; at += 1) {
        await calledSchema('events', schema(at));
    }
}

beforeEach(() => {
    openWorkspace();
    vi.mocked(resolvedSchema).mockClear();
    vi.spyOn(bridge.model, 'schemas').mockResolvedValue(
        success([{ name: 'Order', schema: ORDER }]),
    );
});

afterEach(() => {
    modelsStore.getState().reset();
});

describe('a schema judged over and over', () => {
    it('is resolved once, and again only when the models change', async () => {
        await judge(50, () => calling(0));

        expect(resolvedSchema).toHaveBeenCalledTimes(1);

        modelsStore.getState().setSchema('events', 'Order', '{"required":["total"]}');
        await judge(50, () => calling(0));

        expect(resolvedSchema).toHaveBeenCalledTimes(2);
    });

    it('keeps a bounded number of them, however many are asked for', async () => {
        await judge(100, calling);
        await judge(1, calling);

        expect(resolvedSchema).toHaveBeenCalledTimes(101);
    });
});
