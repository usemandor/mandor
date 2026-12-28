import { conflictOf, type MergeResult, type Texts } from '../value/merge-conflict.js';
import { composeText } from './compose-text.js';
import { textChunks } from './text-chunks.js';

function askAboutText(texts: Texts, path: readonly string[], proposed: string): MergeResult {
    const conflict = conflictOf('text', { ...texts, path });

    return { value: proposed, conflicts: [{ ...conflict, proposed, texts }] };
}

/**
 * Free text: a document, or a string with line breaks. Clean chunks go in whatever side they
 * came from; a chunk both sides edited keeps ours, and the whole text becomes one question that
 * carries the three texts, so the user sees the lines in the place they sit. A text whose lines
 * repeat past the budget is that question at once, without matching lines.
 */
export function mergeText(
    base: string,
    ours: string,
    theirs: string,
    path: readonly string[],
): MergeResult {
    const chunks = textChunks(base, ours, theirs);

    if (chunks === undefined) {
        return askAboutText({ base, ours, theirs }, path, ours);
    }

    const value = composeText(chunks, () => 'ours');

    if (chunks.every((chunk) => 'lines' in chunk)) {
        return { value, conflicts: [] };
    }

    return askAboutText({ base, ours, theirs }, path, value);
}
