import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { registerInboundSchemas } from '../../../src/renderer/activity/inbound-schema.js';
import { useInboundVerdict } from '../../../src/renderer/activity/hooks/useInboundVerdict.js';

const SCHEMA = '{"type": "object", "properties": {"id": {"type": "number"}}}';

function withProvider(schema: string | undefined): () => void {
    return registerInboundSchemas({
        schemaForChannel: vi.fn().mockResolvedValue(schema),
    });
}

type Entry = Parameters<typeof useInboundVerdict>[0];

describe('the verdict of an inbound frame', () => {
    it('judges an inbound frame against the schema of the channel it answers', async () => {
        const off = withProvider(SCHEMA);

        const entry = {
            id: 'e1',
            detail: { at: 0, direction: 'in' as const, data: '{"event": "pedidos", "id": "uno"}' },
        };
        const { result } = renderHook(() => useInboundVerdict(entry));

        await waitFor(() => {
            expect(result.current.issues).toHaveLength(1);
        });

        expect(result.current.issues[0]?.path).toBe('/id');
        off();
    });

    it('judges nothing for a frame this window sent', async () => {
        const off = withProvider(SCHEMA);

        const entry = {
            id: 'e2',
            detail: { at: 0, direction: 'out' as const, data: '{"id": "uno"}' },
        };
        const { result } = renderHook(() => useInboundVerdict(entry));

        await waitFor(() => {
            expect(result.current.issues).toEqual([]);
        });

        off();
    });

    it('keeps silent when the channel pairs with no schema at all', async () => {
        const off = withProvider(undefined);

        const entry = {
            id: 'e3',
            detail: { at: 0, direction: 'in' as const, data: '{"event": "otros"}' },
        };
        const { result } = renderHook(() => useInboundVerdict(entry));

        await waitFor(() => {
            expect(result.current.issues).toEqual([]);
        });

        off();
    });

    function large(id: string, kilobytes: number) {
        const data = `{"event":"pedidos","id":"uno","pad":"${'x'.repeat(kilobytes * 1024)}"}`;

        return { id, detail: { at: 0, direction: 'in' as const, data } };
    }

    it('judges a frame past the size a row names it at', async () => {
        const off = withProvider(SCHEMA);
        const entry = large('e4', 100);
        const { result } = renderHook(() => useInboundVerdict(entry));

        await waitFor(() => {
            expect(result.current.issues).toHaveLength(1);
        });
        off();
    });

    it('leaves a frame too large for a row to whoever can wait for it', async () => {
        const off = withProvider(SCHEMA);
        const entry = large('e5', 200);
        const row = renderHook(() => useInboundVerdict(entry));
        const detail = renderHook(() => useInboundVerdict(entry, Number.POSITIVE_INFINITY));

        await waitFor(() => {
            expect(detail.result.current.issues).toHaveLength(1);
        });
        row.rerender();

        expect(row.result.current).toBe(detail.result.current);
        off();
    });

    it('does not carry the verdict of one frame over to the next', async () => {
        const off = withProvider(SCHEMA);
        const broken: Entry = {
            id: 'e6',
            detail: { at: 0, direction: 'in', data: '{"event":"pedidos","id":"uno"}' },
        };
        const sent: Entry = {
            id: 'e7',
            detail: { at: 0, direction: 'out', data: '{"id":"uno"}' },
        };
        const { result, rerender } = renderHook((entry: Entry) => useInboundVerdict(entry), {
            initialProps: broken,
        });

        await waitFor(() => {
            expect(result.current.issues).toHaveLength(1);
        });
        rerender(sent);

        expect(result.current.issues).toEqual([]);
        off();
    });

    it('judges the list a Socket.IO event carried', async () => {
        const off = withProvider(SCHEMA);
        const entry = {
            id: 'e8',
            detail: { at: 0, direction: 'in' as const, data: '[1]', event: 'pedidos' },
        };
        const { result } = renderHook(() => useInboundVerdict(entry));

        await waitFor(() => {
            expect(result.current.issues).toHaveLength(1);
        });
        off();
    });
});
