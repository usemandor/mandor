import type { EditorSuggestion } from '@mandor/ui';
import { namePlaceAt } from '@mandor/validate';

import type { ModelPlace } from './model-index.js';

/** The first line of what a model says of itself, without the marks of a heading. */
function summaryOf(description: string | undefined): string | undefined {
    const line = description?.trim().split('\n', 1)[0]?.replace(/^#+/, '').trim();

    return line === '' ? undefined : line;
}

/**
 * The models to choose from while a name is written: each with the first line of its
 * description and its folder, and found by either name. Elsewhere in the text there is nothing
 * to offer, and the models are not gone through.
 */
export function modelSuggestions(
    models: ReadonlyMap<string, ModelPlace>,
    text: string,
    offset: number,
): EditorSuggestion[] {
    const place = namePlaceAt(text, offset);

    if (place === undefined) {
        return [];
    }

    return [...models.values()].map(({ name, folder, description }) => ({
        ...place,
        filterText: folder === undefined ? name : `${name} ${folder}`,
        insertText: name,
        kind: 'type',
        label: name,
        note: folder,
        summary: summaryOf(description),
    }));
}
