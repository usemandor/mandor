import { useMessages } from '@mandor/i18n';
import { useMemo } from 'react';

import type { KindWords } from '../lib/kind-words.js';

/** The words of the app for the kinds a file writes; a kind with none reads as written. */
export function useKindWords(): KindWords {
    const messages = useMessages('conflicts');

    return useMemo(
        () => ({
            label: messages('section.kind'),
            word: (value) =>
                messages(`kindName.${value}` as 'kindName.sync', { defaultValue: value }),
        }),
        [messages],
    );
}
