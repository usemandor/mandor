import type { EditorReference } from '@mandor/ui';
import { namedRefSpans } from '@mandor/validate';

import type { ModelPlace } from './model-index.js';

/** What is said of a name: no model has it, or the model that has it cannot be used. */
export type ReferenceWords = {
    missing: (name: string) => string;
    missingNote: string;
    unusable: (name: string) => string;
};

/** The models a schema text calls that exist and cannot be judged by. */
export type UnusableIn = (text: string) => ReadonlySet<string>;

type ReferenceSources = {
    models: ReadonlyMap<string, ModelPlace>;
    unusableIn: UnusableIn;
    words: ReferenceWords;
};

/** Each model a schema text calls: with its folder beside it, and what is wrong with it. */
export function modelReferences(
    text: string,
    { models, unusableIn, words }: ReferenceSources,
): EditorReference[] {
    const spans = namedRefSpans(text);
    const unusable = spans.length === 0 ? null : unusableIn(text);

    return spans.map((span) => {
        const { name } = span;
        const model = models.get(name);

        if (model === undefined) {
            return {
                ...span,
                error: words.missing(name),
                missing: true,
                note: words.missingNote,
            };
        }

        return {
            ...span,
            error: unusable?.has(name) === true ? words.unusable(name) : undefined,
            note: model.folder,
        };
    });
}
