import { defaultSavedGraphqlSchemas, windowBridge } from '@mandor/ipc/testing';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useSavedGraphqlSchema } from '../../src/hooks/useSavedGraphqlSchema.js';

const ORDERS = { id: 'orders', name: 'Orders', sdl: 'type Query { order: ID }' };

/** Puts the schemas of the workspace on the window double, as main keeps them. */
function seed(...schemas: (typeof ORDERS)[]): void {
    Object.assign(windowBridge().savedGraphqlSchemas, defaultSavedGraphqlSchemas(schemas));
}

afterEach(() => {
    cleanup();
});

describe('reading the schema of the workspace a request chose', () => {
    it('hands over its name and its text once the disk answers', async () => {
        seed(ORDERS);

        const { result } = renderHook(() => useSavedGraphqlSchema('w1', 'orders'));

        expect(result.current.facts).toMatchObject({ loading: true, saved: null, source: 'saved' });
        await waitFor(() => {
            expect(result.current.facts).toMatchObject({
                error: null,
                loading: false,
                saved: { name: 'Orders', sdl: ORDERS.sdl },
            });
        });
    });

    it('reads nothing while the request asks its server', async () => {
        seed(ORDERS);

        const read = vi.spyOn(windowBridge().savedGraphqlSchemas, 'read');

        renderHook(() => useSavedGraphqlSchema('w1', undefined));

        // A request that does read comes after it: once it is answered, the first had its turn.
        const { result } = renderHook(() => useSavedGraphqlSchema('w1', 'orders'));

        await waitFor(() => {
            expect(result.current.facts.loading).toBe(false);
        });
        expect(read).toHaveBeenCalledOnce();
    });

    it('says by its code that the schema is gone', async () => {
        seed();

        const { result } = renderHook(() => useSavedGraphqlSchema('w1', 'orders'));

        await waitFor(() => {
            expect(result.current.facts).toMatchObject({
                error: 'graphql-schema-missing',
                loading: false,
                saved: null,
            });
        });
    });

    /** A rename in another tab reaches this one: the file is read again, as a version of its own. */
    it('reads the schema again when the window changes the schemas', async () => {
        seed(ORDERS);

        const { result } = renderHook(() => useSavedGraphqlSchema('w1', 'orders'));

        await waitFor(() => {
            expect(result.current.facts.loading).toBe(false);
        });

        const first = result.current.facts.version;

        await windowBridge().savedGraphqlSchemas.rename({
            id: 'orders',
            name: 'Pedidos',
            workspaceId: 'w1',
        });
        act(() => {
            result.current.refresh();
        });

        await waitFor(() => {
            expect(result.current.facts).toMatchObject({ saved: { name: 'Pedidos' } });
        });
        expect(result.current.facts.version).not.toBe(first);
    });

    /** Changes brought from elsewhere replace the file under the window. */
    it('reads the schema again when its file changes under the window', async () => {
        seed(ORDERS);

        const { result } = renderHook(() => useSavedGraphqlSchema('w1', 'orders'));

        await waitFor(() => {
            expect(result.current.facts.loading).toBe(false);
        });

        seed({ ...ORDERS, sdl: 'type Query { order: String }' });
        act(() => {
            windowBridge().emitRepoChanged({
                changes: [{ area: 'graphql-schema', workspaceId: 'w1', id: 'orders' }],
            });
        });

        await waitFor(() => {
            expect(result.current.facts).toMatchObject({
                saved: { sdl: 'type Query { order: String }' },
            });
        });
    });
});
