import { parse, type ParseError } from 'jsonc-parser';

import { draftOf } from '../schema-resources/schema-draft.js';
import { isRecord } from '../validate-value/schema-issue.js';

import { type NamedRef, namedRefsOf } from './named-refs.js';
import type { UncheckedModel } from './unchecked-model.js';

/** JSON Schema texts by the name a `$ref` calls them. */
export type NamedSchemas = ReadonlyMap<string, string>;

/** The draft a schema is judged by, and the address a model declared it with. */
export type JudgedDraft = { name: string; declared: unknown };

/** The models a schema reaches, the references that call one, and those it cannot judge by. */
export type Reached = {
    models: Map<string, unknown>;
    refs: NamedRef[];
    unchecked: UncheckedModel[];
    /** The one of the schema, or of the first model that declares one when the schema does not. */
    draft: JudgedDraft | undefined;
};

/** The value a schema text says, or nothing when it is not JSON: whoever compiles it says so. */
export function schemaValueOf(text: string): unknown {
    const errors: ParseError[] = [];
    const value: unknown = parse(text, errors, { allowTrailingComma: true });

    return errors.length === 0 ? value : undefined;
}

export function declaredDraft(schema: unknown): JudgedDraft | undefined {
    const name = draftOf(schema);

    return name === undefined
        ? undefined
        : { name, declared: (schema as { $schema: unknown }).$schema };
}

/** Takes one model in, or says why nothing is judged by it. */
function take(reached: Reached, name: string, text: string | undefined): void {
    if (text === undefined) {
        reached.unchecked.push({ name, why: 'missing' });

        return;
    }

    const model = schemaValueOf(text);

    if (!isRecord(model) && typeof model !== 'boolean') {
        reached.unchecked.push({ name, why: 'unreadable' });

        return;
    }

    const own = declaredDraft(model);

    reached.draft ??= own;

    const judged = reached.draft?.name;

    // The checker reads one draft a document: another one would judge by words it does not mean.
    if (own !== undefined && own.name !== judged) {
        reached.unchecked.push({ name, why: 'draft', written: own.name, judged: String(judged) });

        return;
    }

    reached.models.set(name, model);
    reached.refs.push(...namedRefsOf(model));
}

/** Every model the refs reach, straight or through others, read once each so a cycle ends. */
export function reachedBy(root: unknown, refs: NamedRef[], named: NamedSchemas): Reached {
    const reached: Reached = {
        models: new Map(),
        refs: [...refs],
        unchecked: [],
        draft: declaredDraft(root),
    };
    const seen = new Set<string>();

    // A list walked while it grows: what a model calls is followed after it.
    for (const { name } of reached.refs) {
        if (!seen.has(name)) {
            seen.add(name);
            take(reached, name, named.get(name));
        }
    }

    return reached;
}
