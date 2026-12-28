import type { useMessages } from '@mandor/i18n';

type ConflictMessages = ReturnType<typeof useMessages<'conflicts'>>;

/**
 * What a part of a file is called to the person. A part nobody named reads as the other changes,
 * never as the key the file writes and never as nothing.
 */
export function sectionTitle(messages: ConflictMessages, key: string): string {
    // The key comes off a file, not off the collection, so the fallback is the point.
    return messages(`section.${key}` as 'section.file', {
        defaultValue: messages('section.other'),
    });
}
