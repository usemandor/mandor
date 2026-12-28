// What a schema that calls a model by name reads as: `useCalledSchema` and `calledSchema`.

import { success } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { calledSchema, useCalledSchema } from '../src/index.js';
import { modelsStore } from '../src/models-store.js';
import { openWorkspace } from './support/model-tree.js';

const PLAIN = '{"type":"object"} // nothing called';
const CALLING = '{"$ref": "Order"}';
const ORDER = '{"type":"object","required":["lines"]}';

function diskHolds(schema: string) {
    return vi
        .spyOn(bridge.model, 'schemas')
        .mockResolvedValue(success([{ name: 'Order', schema }]));
}

beforeEach(() => {
    openWorkspace();
});

afterEach(() => {
    cleanup();
    modelsStore.getState().reset();
});

describe('a schema as what judges by it reads it (useCalledSchema)', () => {
    it('gives back the text of a schema that calls nothing and asks for no model', () => {
        const read = diskHolds(ORDER);
        const { result } = renderHook(() => useCalledSchema(PLAIN));

        expect(result.current).toBe(PLAIN);
        expect(read).not.toHaveBeenCalled();
    });

    it('puts the model it calls inside, and follows what is typed in it', async () => {
        diskHolds(ORDER);
        const { result } = renderHook(() => useCalledSchema(CALLING));

        await waitFor(() => {
            expect(result.current).toContain('"required":["lines"]');
        });

        act(() => {
            modelsStore.getState().setSchema('events', 'Order', '{"required":["total"]}');
        });

        expect(result.current).toContain('"required":["total"]');
    });
});

describe('the same outside a component (calledSchema)', () => {
    it('reads the models once for whoever asks at the same time, and keeps them', async () => {
        const read = diskHolds(ORDER);
        const [one, other] = await Promise.all([
            calledSchema('events', CALLING),
            calledSchema('events', CALLING),
        ]);
        const later = await calledSchema('events', CALLING);

        expect(one).toContain('"required":["lines"]');
        expect(other).toBe(one);
        expect(later).toBe(one);
        expect(read).toHaveBeenCalledTimes(1);
    });

    it('gives back the text of a schema that calls nothing', async () => {
        const read = diskHolds(ORDER);

        await expect(calledSchema('events', PLAIN)).resolves.toBe(PLAIN);
        expect(read).not.toHaveBeenCalled();
    });
});
