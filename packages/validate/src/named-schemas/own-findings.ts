import { compileSchema, ENDLESS } from '../compile-schema/compile-schema.js';
import { isRecord } from '../validate-value/schema-issue.js';

import { draftCalledBy, loopsByName, type ModelReader, modelReader } from './model-reader.js';
import { namedRefsOf, namesOf } from './named-refs.js';
import {
    declaredDraft,
    type JudgedDraft,
    type NamedSchemas,
    schemaValueOf,
} from './reached-models.js';
import type { UncheckedModel } from './unchecked-model.js';

/** A schema as written; `name` is the one it goes by when it is a model. */
export type OwnSchema = { text: string; name?: string };

/** What one schema answers for: what it writes itself, whatever the models it calls hold. */
export type OwnFindings = { error: string | undefined; unchecked: UncheckedModel[] };

/** A schema text with what it says by its own, and the draft it is judged by. */
type Own = { text: string; calls: string[]; draft: JudgedDraft | undefined };

/** Its calls by name taken out, so what is left is its own, at the paths it wrote. */
function ownOf(text: string, read: ModelReader): Own {
    const root = text.includes('"$ref"') ? schemaValueOf(text) : undefined;
    const refs = isRecord(root) ? namedRefsOf(root) : [];

    if (!isRecord(root) || refs.length === 0) {
        return { text, calls: [], draft: undefined };
    }

    const calls = namesOf(refs);
    const own = declaredDraft(root);
    const draft = own ?? draftCalledBy(calls, read);

    refs.forEach(({ schema }) => delete schema['$ref']);

    if (own === undefined && draft !== undefined) {
        root['$schema'] = draft.declared;
    }

    return { text: JSON.stringify(root), calls, draft };
}

function errorOf(text: string): string | undefined {
    const compiled = compileSchema(text);

    return 'message' in compiled ? compiled.message : undefined;
}

/** Why each called model cannot be judged by; nothing for one that can. Each is judged once. */
function calledJudge(named: NamedSchemas, read: ModelReader) {
    const wrong = new Map<string, boolean>();

    function isWrong(name: string, text: string): boolean {
        const known = wrong.get(name);

        if (known !== undefined) {
            return known;
        }

        const found = errorOf(ownOf(text, read).text) !== undefined;

        wrong.set(name, found);

        return found;
    }

    return (name: string, judged: string | undefined): UncheckedModel[] => {
        const model = read(name);

        if (model === undefined) {
            return [{ name, why: named.has(name) ? 'unreadable' : 'missing' }];
        }

        const written = model.draft?.name;

        if (written !== undefined && written !== judged) {
            return [{ name, why: 'draft', written, judged: String(judged) }];
        }

        return isWrong(name, model.text) ? [{ name, why: 'broken' }] : [];
    };
}

/**
 * What an editor marks: the models a schema calls that exist and cannot be judged by, one that
 * calls itself without end included. The checker has to be loaded.
 */
export function unusableModels(named: NamedSchemas): (text: string) => ReadonlySet<string> {
    const read = modelReader(named);
    const unjudged = calledJudge(named, read);

    return (text) => {
        const own = ownOf(text, read);
        const unusable = own.calls.filter(
            (name) =>
                named.has(name) &&
                (loopsByName(name, read) || unjudged(name, own.draft?.name).length > 0),
        );

        return new Set(unusable);
    };
}

/**
 * What judges every schema of a write by what it wrote itself: its own errors by its own paths,
 * and which of the models it calls by name cannot be judged by. Each model is judged by itself
 * once. Checking a value still reads them all. The checker has to be loaded.
 */
export function ownJudge(named: NamedSchemas): (schema: OwnSchema) => OwnFindings {
    const read = modelReader(named);
    const unjudged = calledJudge(named, read);

    return ({ text, name }) => {
        const own = ownOf(text, read);
        // A loop of models is said in the ones that make it: who calls them wrote no loop.
        const looping = name !== undefined && loopsByName(name, read) ? ENDLESS : undefined;

        return {
            error: errorOf(own.text) ?? looping,
            unchecked: own.calls.flatMap((each) => unjudged(each, own.draft?.name)),
        };
    };
}
