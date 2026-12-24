import { useLanguage, useMessages } from '@mandor/i18n';
import { useMemo } from 'react';

import { pickByKind, type ActivityEntry, type ByEntryKind } from '../activity-entry.js';
import { entryWords, type EntryWords } from '../lib/entry-words.js';
import { eventNameOf } from '../lib/event-name.js';

/** The payload an entry may name itself in: bytes and lines that are no frame name nothing. */
const PAYLOAD_OF_KIND: ByEntryKind<string> = {
    'connection-message': ({ detail }) => (detail.binary === true ? '' : detail.data),
    'connection-fault': () => '',
    'connection-status': () => '',
    'connection-script': () => '',
};

/** The words of an entry in the language of the window. */
export function useEntryWords(entry: ActivityEntry): EntryWords {
    const labels = useMessages('connections');
    const language = useLanguage();
    const payload = pickByKind(PAYLOAD_OF_KIND, entry);
    // Reading the name written inside a payload is a parse, and the band over a detail draws
    // again with every frame that crosses: once per payload, not once per draw.
    const written = useMemo(() => eventNameOf(payload) ?? undefined, [payload]);

    return entryWords(entry, labels, language, written);
}
