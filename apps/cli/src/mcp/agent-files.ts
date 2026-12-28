import { filesNamedIn } from '@mandor/interop-core';
import { type CollectionItem, withFileIds } from '@mandor/schema';

/**
 * The body an agent writes, over the one the item held. It names no file: the person chooses each
 * one in the app, so the only paths it may hand back are the ones an older version wrote there.
 * Its file fields keep their ids, or take one, and so what the person chose stays chosen.
 */
export function withoutAgentFiles(
    next: CollectionItem['body'],
    held: CollectionItem['body'],
): CollectionItem['body'] {
    const before = new Set(filesNamedIn(held));

    if (filesNamedIn(next).some((file) => !before.has(file))) {
        throw new Error(
            'You do not choose files: leave a file field without value and a binary body without file, and ask the person to choose it in the app.',
        );
    }

    return withFileIds(next, held);
}
