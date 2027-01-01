import { MessagesProvider, useMessages } from '@mandor/i18n';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { faultWords } from '../../../src/renderer/activity/lib/fault-words.js';

function Wrapper({ children }: { children: ReactNode }) {
    return <MessagesProvider preferences={{ language: 'en' }}>{children}</MessagesProvider>;
}

function wordsOf(transport?: 'sse'): string {
    const { result } = renderHook(() => useMessages('errors'), { wrapper: Wrapper });

    return faultWords(result.current, { at: 0, code: 'ws-url-scheme', transport });
}

describe('the sentence of a fault', () => {
    it('names the schemes of what the connection speaks, and leaves no gap without one', () => {
        expect(wordsOf('sse')).toContain('http://, https://');
        expect(wordsOf()).not.toContain('{{');
    });
});
