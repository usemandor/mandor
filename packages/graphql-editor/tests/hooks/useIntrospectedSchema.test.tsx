import { failure, success, type ErrorCode, type GraphqlSchemaKept, type Result } from '@mandor/ipc';
import { tabOfTest } from '@mandor/ui/testing/view-memory';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useIntrospectedSchema } from '../../src/hooks/useIntrospectedSchema.js';
import { graphqlCacheOf } from '../support/graphql-cache.js';

/** The server every place of these tests reaches, as main names it. */
const SERVER = 'a'.repeat(64);

const KEPT: GraphqlSchemaKept = { key: SERVER, cache: graphqlCacheOf('type Query { kept: Int }') };
const ASKED: GraphqlSchemaKept = {
    key: SERVER,
    cache: {
        ...graphqlCacheOf('type Query { asked: Int }'),
        fetchedAt: '2026-09-02T10:00:00.000Z',
    },
};

type Place = string | null;

/** The hook as an app wires it: what it reads and what it asks, each a spy. */
function wire(place: Place, asking = true, wrapper?: ReturnType<typeof tabOfTest>['Tab']) {
    const read = vi.fn<() => Promise<Result<GraphqlSchemaKept | null>>>(() =>
        Promise.resolve(success(KEPT)),
    );
    const introspect = vi.fn<() => Promise<Result<GraphqlSchemaKept>>>(() =>
        Promise.resolve(success(ASKED)),
    );
    const view = renderHook(
        (at: Place) => useIntrospectedSchema({ asking, introspect, place: at, read }),
        { initialProps: place, ...(wrapper !== undefined && { wrapper }) },
    );

    return { introspect, read, ...view };
}

afterEach(() => {
    cleanup();
});

describe('the schema of the server a request or a connection points at', () => {
    it('is being read until the schema kept for the server answers', async () => {
        const { read, result } = wire('a');

        expect(result.current.facts).toMatchObject({ cache: null, loading: true });
        await waitFor(() => {
            expect(result.current.facts).toMatchObject({ cache: KEPT.cache, loading: false });
        });
        expect(read).toHaveBeenCalledOnce();
    });

    it('reads again, and shows nothing of the old one, when the server changes', async () => {
        const { read, rerender, result } = wire('a');

        await waitFor(() => {
            expect(result.current.facts.loading).toBe(false);
        });
        rerender('b');

        expect(result.current.facts).toMatchObject({ cache: null, loading: true });
        await waitFor(() => {
            expect(result.current.facts.loading).toBe(false);
        });
        expect(read).toHaveBeenCalledTimes(2);
    });

    it('reads and asks nothing while it is off, or when there is no server yet', () => {
        const off = wire('a', false);
        const none = wire(null);

        act(() => {
            none.result.current.refresh();
        });

        expect(off.read).not.toHaveBeenCalled();
        expect(none.read).not.toHaveBeenCalled();
        expect(none.introspect).not.toHaveBeenCalled();
        expect(off.result.current.facts).toMatchObject({ cache: null, loading: false });
    });

    it('asks the server on request, says it is loading, and keeps what it answers', async () => {
        const { introspect, result } = wire('a');

        await waitFor(() => {
            expect(result.current.facts.loading).toBe(false);
        });
        act(() => {
            result.current.refresh();
        });

        expect(result.current.facts.loading).toBe(true);
        await waitFor(() => {
            expect(result.current.facts).toMatchObject({ cache: ASKED.cache, loading: false });
        });
        expect(introspect).toHaveBeenCalledOnce();
    });

    it('keeps the schema it had when the ask fails, and says why by its code', async () => {
        const { introspect, result } = wire('a');

        introspect.mockResolvedValue(failure('ws-send-failed', 'no socket'));
        await waitFor(() => {
            expect(result.current.facts.cache).toBe(KEPT.cache);
        });
        act(() => {
            result.current.refresh();
        });

        await waitFor(() => {
            expect(result.current.facts).toMatchObject({
                cache: KEPT.cache,
                error: 'ws-send-failed',
                loading: false,
            });
        });
    });

    it('drops the answer of an ask that a later one replaced', async () => {
        const { introspect, result } = wire('a');
        const answers: ((value: Result<GraphqlSchemaKept>) => void)[] = [];

        introspect.mockImplementation(
            () =>
                new Promise((resolve) => {
                    answers.push(resolve);
                }),
        );
        await waitFor(() => {
            expect(result.current.facts.loading).toBe(false);
        });
        act(() => {
            result.current.refresh();
            result.current.refresh();
        });
        await act(async () => {
            answers[1]?.(success(ASKED));
            answers[0]?.(success(KEPT));
            await Promise.resolve();
        });

        expect(result.current.facts.cache).toBe(ASKED.cache);
    });

    /** Each read crosses from main as a copy of its own; the window holds one for the server. */
    it('shares one copy, and one version, among the places that reach the same server', async () => {
        function copyRead() {
            return vi.fn(() => Promise.resolve(success(structuredClone(KEPT))));
        }

        const options = { asking: true, introspect: vi.fn() };
        const one = renderHook(() =>
            useIntrospectedSchema({ ...options, place: 'one', read: copyRead() }),
        );
        const other = renderHook(() =>
            useIntrospectedSchema({ ...options, place: 'other', read: copyRead() }),
        );

        await waitFor(() => {
            expect(one.result.current.facts.cache).not.toBeNull();
            expect(other.result.current.facts.cache).not.toBeNull();
        });

        expect(other.result.current.facts.cache).toBe(one.result.current.facts.cache);
        expect(other.result.current.facts.version).toBe(one.result.current.facts.version);
    });

    it('keeps apart two servers, and a place where nothing is kept', async () => {
        const elsewhere = { ...KEPT, key: 'b'.repeat(64) };
        const options = { asking: true, introspect: vi.fn() };
        const one = renderHook(() =>
            useIntrospectedSchema({
                ...options,
                place: 'one',
                read: () => Promise.resolve(success(KEPT)),
            }),
        );
        const other = renderHook(() =>
            useIntrospectedSchema({
                ...options,
                place: 'other',
                read: () => Promise.resolve(success(elsewhere)),
            }),
        );
        const none = renderHook(() =>
            useIntrospectedSchema({
                ...options,
                place: 'none',
                read: () => Promise.resolve(success(null)),
            }),
        );

        await waitFor(() => {
            expect(none.result.current.facts.loading).toBe(false);
            expect(other.result.current.facts.cache).not.toBeNull();
        });

        expect(other.result.current.facts.version).not.toBe(one.result.current.facts.version);
        expect(none.result.current.facts.version).not.toBe(one.result.current.facts.version);
    });
});

describe('a schema asked while the socket that answers it is shut', () => {
    /** The hook as the connection wires it: the ask fails with the code given, and it can be asked or not. */
    function wireSocket(code: ErrorCode) {
        const introspect = vi.fn<() => Promise<Result<GraphqlSchemaKept>>>(() =>
            Promise.resolve(failure(code, 'no socket')),
        );
        const read = vi.fn<() => Promise<Result<GraphqlSchemaKept | null>>>(() =>
            Promise.resolve(success(KEPT)),
        );
        const view = renderHook(
            (askable: boolean) =>
                useIntrospectedSchema({ askable, asking: true, introspect, place: 'a', read }),
            { initialProps: false },
        );

        return { introspect, ...view };
    }

    async function askedWhileShut(code: ErrorCode) {
        const wired = wireSocket(code);

        await waitFor(() => {
            expect(wired.result.current.facts.loading).toBe(false);
        });
        act(() => {
            wired.result.current.refresh();
        });
        await waitFor(() => {
            expect(wired.result.current.facts.error).toBe(code);
        });

        return wired;
    }

    it('drops the «connect first» error once it can be asked, and does not ask by itself', async () => {
        const { introspect, rerender, result } = await askedWhileShut('graphql-schema-closed');

        rerender(true);

        expect(result.current.facts).toMatchObject({ cache: KEPT.cache, error: null });
        expect(introspect).toHaveBeenCalledOnce();
    });

    it('keeps the error while it still cannot be asked', async () => {
        const { rerender, result } = await askedWhileShut('graphql-schema-closed');

        rerender(false);

        expect(result.current.facts.error).toBe('graphql-schema-closed');
    });

    it('keeps any other error when it can be asked: only this one was about the shut socket', async () => {
        const { rerender, result } = await askedWhileShut('graphql-introspection');

        rerender(true);

        expect(result.current.facts.error).toBe('graphql-introspection');
    });

    it('is not read again when its tab comes back in front', async () => {
        const tab = tabOfTest();
        const first = wire('a', true, tab.Tab);

        await waitFor(() => {
            expect(first.result.current.facts.loading).toBe(false);
        });
        tab.away(first.unmount);

        const again = wire('a', true, tab.Tab);

        expect(again.result.current.facts).toMatchObject({ cache: KEPT.cache, loading: false });
        expect(again.read).not.toHaveBeenCalled();
    });

    it('shows the answer of an ask made before another tab covered it', async () => {
        const tab = tabOfTest();
        const first = wire('a', true, tab.Tab);

        await waitFor(() => {
            expect(first.result.current.facts.loading).toBe(false);
        });
        act(() => {
            first.result.current.refresh();
        });
        tab.away(first.unmount);

        const again = wire('a', true, tab.Tab);

        await waitFor(() => {
            expect(again.result.current.facts).toMatchObject({
                cache: ASKED.cache,
                loading: false,
            });
        });
    });
});
