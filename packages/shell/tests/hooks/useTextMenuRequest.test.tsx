import { cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type TextMenuRequest, useTextMenuRequest } from '../../src/hooks/useTextMenuRequest.js';

afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
});

describe('hearing a request for the menu of a text', () => {
    it('tells a pointer from a key, and claims the request over a field', () => {
        const open = vi.fn<(request: TextMenuRequest) => void>();

        document.body.innerHTML = '<input>';
        renderHook(() => {
            useTextMenuRequest(open);
        });

        const field = document.querySelector('input') ?? document.body;
        const free = fireEvent.contextMenu(field, { button: 2, clientX: 5, clientY: 9 });

        fireEvent.contextMenu(field, { button: 0 });

        expect(free).toBe(false);
        expect(open.mock.calls.map(([request]) => [request.pointed, request.at])).toEqual([
            [true, { x: 5, y: 9 }],
            [false, { x: 0, y: 0 }],
        ]);
    });

    it('stops listening with its owner, and leaves alone what has no text', () => {
        const open = vi.fn<(request: TextMenuRequest) => void>();

        document.body.innerHTML = '<input><p>text</p>';
        const hook = renderHook(() => {
            useTextMenuRequest(open);
        });

        fireEvent.contextMenu(document.querySelector('p') ?? document.body);
        hook.unmount();
        fireEvent.contextMenu(document.querySelector('input') ?? document.body);

        expect(open).not.toHaveBeenCalled();
    });
});
