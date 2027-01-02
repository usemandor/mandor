import { act, renderHook } from '@testing-library/react';
import { use } from 'react';
import { describe, expect, it } from 'vitest';

import { useEventChoice } from '../../../src/renderer/response/hooks/useEventChoice.js';
import { EventChoiceContext } from '../../../src/renderer/response/lib/event-choice.js';

const FIRST = { data: 'one', seq: 1 };
const SECOND = { data: 'two', seq: 2 };

describe('the event of an answer that is open (useEventChoice)', () => {
    it('is drawn while its list is on screen, as the part of an answer it is', () => {
        const { result } = renderHook(() => useEventChoice('one'));

        act(() => {
            result.current.choice.choose(FIRST);
        });

        expect(result.current.opened).toBeUndefined();

        act(() => {
            result.current.choice.setListed('call');
        });

        expect(result.current.opened).toEqual({ event: FIRST, source: 'call' });
    });

    it('gives way to the next one chosen, and closes when it is chosen again', () => {
        const { result } = renderHook(() => useEventChoice('one'));

        function choose(event: typeof FIRST): void {
            act(() => {
                result.current.choice.choose(event);
            });
        }

        choose(FIRST);
        choose(SECOND);

        expect(result.current.choice.chosen).toBe(SECOND);

        choose(SECOND);

        expect(result.current.choice.chosen).toBeUndefined();
    });

    it('belongs to its answer: the next one starts with nothing open', () => {
        const { rerender, result } = renderHook(({ answer }) => useEventChoice(answer), {
            initialProps: { answer: 'one' },
        });

        act(() => {
            result.current.choice.choose(FIRST);
        });
        rerender({ answer: 'two' });

        expect(result.current.choice.chosen).toBeUndefined();
    });

    it('opens nothing for a list that is in no card', () => {
        const { result } = renderHook(() => use(EventChoiceContext));

        act(() => {
            result.current.choose(FIRST);
            result.current.setListed('stream');
        });

        expect(result.current.chosen).toBeUndefined();
    });
});
