import { cleanup, fireEvent, renderHook } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import {
    arrivalStore,
    askArrival,
    forgetArrival,
    takeArrival,
    useArrival,
    type Arrival,
} from '../../src/arrival/arrival.js';

const PLACE: Arrival = { resource: 'item:a', part: 'schema', name: 'Order' };

describe('a place asked to be taken to', () => {
    afterEach(() => {
        cleanup();
        forgetArrival();
    });

    it('reaches only whoever paints that part of that resource', () => {
        const own = renderHook(() => useArrival('item:a', 'schema'));
        const otherPart = renderHook(() => useArrival('item:a', 'headers'));
        const otherResource = renderHook(() => useArrival('item:b', 'schema'));
        const nobody = renderHook(() => useArrival(undefined, 'schema'));

        act(() => {
            askArrival(PLACE);
        });

        expect(own.result.current).toBe(PLACE);
        expect(otherPart.result.current).toBeNull();
        expect(otherResource.result.current).toBeNull();
        expect(nobody.result.current).toBeNull();
    });

    it('is taken once', () => {
        askArrival(PLACE);
        takeArrival(PLACE);

        expect(arrivalStore.getState().asked).toBeNull();
    });

    it('is not taken by a late holder of one asked before', () => {
        const newer = { ...PLACE, name: 'User' };

        askArrival(PLACE);
        askArrival(newer);
        takeArrival(PLACE);

        expect(arrivalStore.getState().asked).toBe(newer);
    });

    it('is given up once the person presses or types somewhere else', () => {
        askArrival(PLACE);
        fireEvent.pointerDown(document.body);

        expect(arrivalStore.getState().asked).toBeNull();

        askArrival(PLACE);
        fireEvent.keyDown(document.body, { key: 'a' });

        expect(arrivalStore.getState().asked).toBeNull();
    });

    it('stays while a modifier is held for what comes next', () => {
        askArrival(PLACE);
        fireEvent.keyDown(document.body, { key: 'Control' });

        expect(arrivalStore.getState().asked).toBe(PLACE);
    });
});
