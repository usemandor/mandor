// What a schema that calls a model by name reads as: `useCalledSchema`, `calledSchema` and what
// `useModelNote` says of the models neither could judge by (`lib/without-models` when none is read).

import { failure, success } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { calledSchema, useCalledSchema, useCalledSchemas, useModelNote } from '../src/index.js';
import { modelsStore } from '../src/models-store.js';
import { AppProviders } from './support/app-providers.js';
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

describe('several schemas read at once (useCalledSchemas)', () => {
    it('puts the models inside each one that calls them, in their order', async () => {
        const texts = [PLAIN, CALLING];

        diskHolds(ORDER);
        const { result } = renderHook(() => useCalledSchemas(texts));

        await waitFor(() => {
            expect(result.current[1]?.text).toContain('"required":["lines"]');
        });

        expect(result.current.map((each) => each.whole)).toEqual([true, true]);
        expect(result.current[0]?.text).toBe(PLAIN);
    });
});

describe('a schema as what judges by it reads it (useCalledSchema)', () => {
    it('gives back the text of a schema that calls nothing and asks for no model', () => {
        const read = diskHolds(ORDER);
        const { result } = renderHook(() => useCalledSchema(PLAIN));

        expect(result.current).toEqual({ text: PLAIN, unchecked: [], whole: true });
        expect(read).not.toHaveBeenCalled();
    });

    it('says nothing while the models are read, then puts them inside and follows them', async () => {
        diskHolds(ORDER);
        const { result } = renderHook(() => useCalledSchema(CALLING));

        expect(result.current).toEqual({ text: '', unchecked: [], whole: false });

        await waitFor(() => {
            expect(result.current.text).toContain('"required":["lines"]');
        });

        expect(result.current.whole).toBe(true);

        act(() => {
            modelsStore.getState().setSchema('events', 'Order', '{"required":["total"]}');
        });

        expect(result.current.text).toContain('"required":["total"]');
    });

    it('names the models it cannot judge by, and is then not whole', async () => {
        diskHolds('not a schema');
        const calling = '{"allOf": [{"$ref": "Order"}, {"$ref": "Ghost"}]}';
        const { result } = renderHook(() => useCalledSchema(calling));

        await waitFor(() => {
            expect(result.current.unchecked).toHaveLength(2);
        });

        expect(result.current.unchecked).toEqual([
            { name: 'Order', why: 'unreadable' },
            { name: 'Ghost', why: 'missing' },
        ]);
        expect(result.current.whole).toBe(false);
    });
});

describe('what is said of the models not judged by (useModelNote)', () => {
    it('names each one and why, and says nothing when there is none', () => {
        const { result } = renderHook(
            () =>
                useModelNote([
                    { name: 'Ghost', why: 'missing' },
                    { name: 'Order', why: 'unreadable' },
                ]),
            { wrapper: AppProviders },
        );

        expect(result.current).toBe(
            'Not checked: no model is called Ghost · Not checked: the model Order cannot be used',
        );
        expect(
            renderHook(() => useModelNote([]), { wrapper: AppProviders }).result.current,
        ).toBeUndefined();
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

        expect(one?.text).toContain('"required":["lines"]');
        expect(other).toEqual(one);
        expect(later).toEqual(one);
        expect(read).toHaveBeenCalledTimes(1);
    });

    it('gives back the text of a schema that calls nothing', async () => {
        const read = diskHolds(ORDER);

        await expect(calledSchema('events', PLAIN)).resolves.toEqual({
            text: PLAIN,
            unchecked: [],
        });
        expect(read).not.toHaveBeenCalled();
    });

    it('gives nothing to judge by while the models cannot be read', async () => {
        vi.spyOn(bridge.model, 'schemas').mockResolvedValue(failure('fs-read', 'no'));

        await expect(calledSchema('events', CALLING)).resolves.toBeUndefined();
    });
});
