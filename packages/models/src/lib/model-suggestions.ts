import type { EditorSuggestion } from '@mandor/ui';
import { namePlaceAt } from '@mandor/validate';

import type { ModelPlace } from './model-index.js';
import { modelSummary } from './model-summary.js';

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

    // Each one writes the quotes too, as the JSON service writes the `#` it offers there: two
    // ranges that start apart are ranked by how much of each was typed, and that one would lead.
    const from = place.from - 1;
    const to = place.to + Number(text.startsWith('"', place.to));

    return [...models.values()].map(({ name, folder, description }) => ({
        from,
        to,
        filterText: `"${folder === undefined ? name : `${name} ${folder}`}`,
        insertText: `"${name}"`,
        kind: 'type',
        label: name,
        note: folder,
        // Ahead of that `#`: a model is what is being looked for.
        sortText: `!${name}`,
        summary: modelSummary(description),
    }));
}
