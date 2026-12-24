import { MessagesProvider } from '@mandor/i18n';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useEntryWords } from '../../../../src/renderer/activity/hooks/useEntryWords.js';
import { messageEntryOf, statusEntryOf } from '../../support/activity-entries.js';

describe('the words of an entry in the window', () => {
    it('speaks the language of the window', () => {
        const { result } = renderHook(() => useEntryWords(statusEntryOf('disconnected')), {
            wrapper: ({ children }) => (
                <MessagesProvider preferences={{ language: 'es' }}>{children}</MessagesProvider>
            ),
        });

        expect(result.current.hint).toBe('Desconectada');
    });

    /** The band over a detail draws again with every frame: a payload is parsed for its name once. */
    it('reads the name written inside a payload once, however many times it is drawn', () => {
        const data = '{"event": "DeviceLogin"}';
        const parse = vi.spyOn(JSON, 'parse');
        const { rerender, result } = renderHook(() => useEntryWords(messageEntryOf({ data })));

        rerender();

        expect(result.current.name).toBe('DeviceLogin');
        expect(parse.mock.calls.filter(([text]) => text === data)).toHaveLength(1);

        parse.mockRestore();
    });
});
