import { act, renderHook } from '@testing-library/react';
import { payloadState, schemaState } from '@mandor/validate';
import { describe, expect, it, vi } from 'vitest';

import { useDraftState } from '../../src/hooks/useDraftState.js';

describe('what a text offers its action (useDraftState)', () => {
    it('reads the first text at once, and what is typed once the typing pauses', () => {
        vi.useFakeTimers();

        const { result, rerender } = renderHook(
            ({ text }) => useDraftState(schemaState, text, 'one'),
            { initialProps: { text: '{ "type": "object" }' } },
        );

        expect(result.current).toBe('ready');

        rerender({ text: '{ "type": ' });
        expect(result.current).toBe('ready');

        act(() => {
            vi.runAllTimers();
        });
        expect(result.current).toBe('broken');

        vi.useRealTimers();
    });

    it('reads the text of another document at once', () => {
        const { result, rerender } = renderHook(
            ({ owner, text }) => useDraftState(payloadState, text, owner),
            { initialProps: { owner: 'one', text: '' } },
        );

        rerender({ owner: 'two', text: '{}' });

        expect(result.current).toBe('ready');
    });
});
