import { compileSchema } from '../compile-schema/compile-schema.js';
import type { CompiledSchema } from '../compiled-schema/compiled-schema.js';
import { isRecord } from '../validate-value/schema-issue.js';
import { validateValue } from '../validate-value/validate-value.js';

import { valueAt } from './prune-cuts.js';

/** What a property of another branch is given, so that branch stops taking the value. */
const BREAKERS: readonly unknown[] = [null, 0, '', true];

/** Draws the value a schema asks for, with the seed of the sample. */
type Draw = (schema: object) => unknown;

type Schema = Record<string, unknown>;

type Reading = { root: Schema; draw: Draw };

/** One `oneOf` or `anyOf`: the schema that holds it and its branches. */
type Choice = Reading & { node: Schema; branches: readonly unknown[] };

/**
 * The sample with each `oneOf` met by one branch and no other, and each `anyOf` by one at least. The
 * engine fills no optional property inside a `oneOf`, and the empty object meets every branch that
 * requires nothing: a branch is filled, and where another still takes the value, one of its
 * properties is given what it refuses.
 */
export function onlyOneMet(schema: unknown, drawn: unknown, draw: Draw): unknown {
    if (!isRecord(schema) || meets(drawn, schema, schema)) {
        return drawn;
    }

    return settled(drawn, schema, { root: schema, draw });
}

/**
 * The value and what hangs from it, settled where the schema asks for a choice. `seen` holds the
 * schemas already read for this same value, so one that applies itself ends.
 */
function settled(
    value: unknown,
    schema: unknown,
    reading: Reading,
    seen: ReadonlySet<Schema> = new Set(),
): unknown {
    const node = resolved(schema, reading.root);

    if (node === undefined || seen.has(node)) {
        return value;
    }

    const choices = [listOf(node['oneOf']), listOf(node['anyOf'])];
    const chosen = choices.reduce<unknown>(
        (held, branches) =>
            branches.length === 0 ? held : oneMet(held, { ...reading, node, branches }),
        value,
    );
    const taken = choices.flat().filter((branch) => meets(chosen, branch, reading.root));
    const parts = [...listOf(node['allOf']), ...taken];

    return parts.reduce<unknown>(
        (held, part) => settled(held, part, reading, new Set([...seen, node])),
        within(chosen, node, reading),
    );
}

function listOf(written: unknown): readonly unknown[] {
    return Array.isArray(written) ? written : [];
}

function within(value: unknown, { properties, items }: Schema, reading: Reading): unknown {
    if (Array.isArray(value)) {
        return value.map((item: unknown) => settled(item, items, reading));
    }

    if (!isRecord(value) || !isRecord(properties)) {
        return value;
    }

    return Object.fromEntries(
        Object.entries(value).map(([key, held]) => [
            key,
            Object.hasOwn(properties, key) ? settled(held, properties[key], reading) : held,
        ]),
    );
}

/** The first candidate that meets the whole, those that need nothing broken before the rest. */
function oneMet(value: unknown, choice: Choice): unknown {
    const { node, root, branches } = choice;

    if (meets(value, node, root)) {
        return value;
    }

    const filled = branches.map((branch) => ({
        branch,
        candidate: filledOf(value, branch, choice),
    }));
    const apart = filled.find(({ candidate }) => meets(candidate, node, root));

    if (apart !== undefined) {
        return apart.candidate;
    }

    for (const { branch, candidate } of filled) {
        const broken = toldApart(candidate, branch, choice);

        if (meets(broken, node, root)) {
            return broken;
        }
    }

    // A branch that takes any object is told apart only by a value of no branch's own.
    const spare = BREAKERS.findIndex((each) => meets(each, node, root));

    // By its place: `null` is one of them.
    return spare < 0 ? value : BREAKERS[spare];
}

/** The value with what one branch describes: an `anyOf` of it has its optional properties filled. */
function filledOf(value: unknown, branch: unknown, { root, draw }: Choice): unknown {
    const { $defs, definitions } = root;
    const drawn = draw({ anyOf: [branch], $defs, definitions });

    return isRecord(value) && isRecord(drawn) ? { ...value, ...drawn } : drawn;
}

/** The candidate of `own` with each other branch that takes it broken by one of its properties. */
function toldApart(candidate: unknown, own: unknown, choice: Choice): unknown {
    const others = choice.branches.filter((branch) => branch !== own);

    return others.reduce<unknown>(
        (held, other) => refusedBy(held, { own, other }, choice),
        candidate,
    );
}

/** The candidate as `other` refuses it and `own` still takes it, or the candidate when it cannot. */
function refusedBy(
    candidate: unknown,
    { own, other }: { own: unknown; other: unknown },
    { root }: Choice,
): unknown {
    if (!isRecord(candidate) || !meets(candidate, other, root)) {
        return candidate;
    }

    const mine = namesOf(own, root);
    const theirs = namesOf(other, root).filter((name) => !mine.includes(name));
    const tries = theirs.flatMap((name) =>
        BREAKERS.map((breaker) => ({ ...candidate, [name]: breaker })),
    );

    return tries.find((each) => !meets(each, other, root) && meets(each, own, root)) ?? candidate;
}

function namesOf(branch: unknown, root: Schema): string[] {
    const properties = resolved(branch, root)?.['properties'];

    return isRecord(properties) ? Object.keys(properties) : [];
}

/** The schema a node stands for: the one it points at, where it is a reference into the document. */
function resolved(schema: unknown, root: Schema): Schema | undefined {
    if (!isRecord(schema)) {
        return undefined;
    }

    const { $ref } = schema;

    if (typeof $ref !== 'string' || !$ref.startsWith('#/')) {
        return schema;
    }

    const target = valueAt(root, $ref.slice(1));

    return isRecord(target) ? target : undefined;
}

/** Judged as the editor judges it; what cannot be judged is taken as met. */
function meets(value: unknown, schema: unknown, root: Schema): boolean {
    const judge = judgeOf(schema, root);

    return judge === null || !validateValue(judge, value)?.length;
}

/** Each schema of a document compiled once: a list asks the same one for each of its items. */
const judges = new WeakMap<object, CompiledSchema | null>();

function judgeOf(schema: unknown, { $schema, $defs, definitions }: Schema): CompiledSchema | null {
    const key = isRecord(schema) ? schema : { schema };
    const known = judges.get(key);

    if (known !== undefined) {
        return known;
    }

    const compiled = compileSchema(
        JSON.stringify({ $schema, allOf: [schema], $defs, definitions }),
    );
    const judge = compiled.ok ? compiled.schema : null;

    judges.set(key, judge);

    return judge;
}
