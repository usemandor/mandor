import { appliedInPlace } from '../compile-schema/self-reference.js';
import { isRecord } from '../validate-value/schema-issue.js';

import { namedRefsOf, namesOf } from './named-refs.js';
import {
    declaredDraft,
    type JudgedDraft,
    type NamedSchemas,
    schemaValueOf,
} from './reached-models.js';

/** What one model writes itself: its draft, what it calls and what of that it applies in place. */
type ReadModel = {
    text: string;
    draft: JudgedDraft | undefined;
    calls: string[];
    inPlace: string[];
};

/** The model of a name, or nothing when its text is no schema. */
export type ModelReader = (name: string) => ReadModel | undefined;

function readModel(text: string): ReadModel | undefined {
    const value = schemaValueOf(text);

    if (!isRecord(value)) {
        return typeof value === 'boolean'
            ? { text, draft: undefined, calls: [], inPlace: [] }
            : undefined;
    }

    const refs = namedRefsOf(value);
    const applied = appliedInPlace(value);

    return {
        text,
        draft: declaredDraft(value),
        calls: namesOf(refs),
        inPlace: namesOf(refs.filter(({ schema }) => applied.has(schema))),
    };
}

/** Each model read once, however many schemas call it. */
export function modelReader(named: NamedSchemas): ModelReader {
    const read = new Map<string, ReadModel | undefined>();

    return (name) => {
        if (!read.has(name)) {
            const text = named.get(name);

            read.set(name, text === undefined ? undefined : readModel(text));
        }

        return read.get(name);
    };
}

/** The first draft declared by the models reached from these names, the nearest first. */
export function draftCalledBy(
    names: readonly string[],
    read: ModelReader,
): JudgedDraft | undefined {
    const reached = new Set(names);

    // A set walked while it grows is walked whole: what a model calls is followed after it.
    for (const name of reached) {
        const model = read(name);

        if (model?.draft !== undefined) {
            return model.draft;
        }

        model?.calls.forEach((next) => reached.add(next));
    }

    return undefined;
}

/** Whether a model reaches itself through calls that never move into the value. */
export function loopsByName(name: string, read: ModelReader): boolean {
    const reached = new Set(read(name)?.inPlace);

    for (const next of reached) {
        read(next)?.inPlace.forEach((further) => reached.add(further));
    }

    return reached.has(name);
}
