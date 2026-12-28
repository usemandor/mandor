import type { EditorReference } from '@mandor/ui';
import { namedRefSpans } from '@mandor/validate';

import type { ModelPlace } from './model-index.js';

/** What is said of a name no model has: the short note beside it, and the whole warning. */
export type MissingWords = { note: string; warning: (name: string) => string };

/** Each model a schema text calls: with its folder beside it, or said to be missing. */
export function modelReferences(
    text: string,
    models: ReadonlyMap<string, ModelPlace>,
    missing: MissingWords,
): EditorReference[] {
    return namedRefSpans(text).map((span) => {
        const model = models.get(span.name);

        if (model === undefined) {
            return { ...span, note: missing.note, warning: missing.warning(span.name) };
        }

        return { ...span, note: model.folder };
    });
}
