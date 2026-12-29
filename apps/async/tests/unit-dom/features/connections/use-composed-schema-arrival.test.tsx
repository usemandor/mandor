import { askArrival } from '@mandor/shell';
import { cleanup, fireEvent, renderHook } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useComposedSchemaArrival } from '../../../../src/renderer/features/connections/hooks/useComposedSchemaArrival.js';

const EVENT = 'mandor://demo/payments/item/message/saludo';

afterEach(() => {
    cleanup();
    // Any act of the person drops what was asked for.
    fireEvent.pointerDown(window);
});

describe('being taken to the schema of the composed event', () => {
    it('shows the schema, and only for the composed event', () => {
        const show = vi.fn();

        renderHook(() => {
            useComposedSchemaArrival(EVENT, show);
        });
        act(() => {
            askArrival({ resource: 'other', part: 'schema', name: 'Order' });
        });

        expect(show).not.toHaveBeenCalled();

        act(() => {
            askArrival({ resource: EVENT, part: 'schema', name: 'Order' });
        });

        expect(show).toHaveBeenCalledWith('schema');
    });
});
