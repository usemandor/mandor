/**
 * A model a schema calls and cannot judge by: none has the name, the one that does cannot be
 * read, it is written for another draft than the rest of the schema, or what it writes is wrong.
 */
export type UncheckedModel = {
    name: string;
    why: 'missing' | 'unreadable' | 'draft' | 'broken';
    /** The draft of the model, and the one the schema is judged by. */
    written?: string;
    judged?: string;
};

const REASONS: Record<UncheckedModel['why'], (model: UncheckedModel) => string> = {
    missing: () => 'no model is called that',
    unreadable: () => 'it cannot be read as a schema',
    broken: () => 'its own schema is wrong',
    draft: ({ written, judged }) =>
        `it is written for ${String(written)} and the schema for ${String(judged)}`,
};

/** Why a model was not judged by, as the end of a sentence that names it. */
export function uncheckedReason(model: UncheckedModel): string {
    return REASONS[model.why](model);
}
