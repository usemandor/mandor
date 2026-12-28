import { isRecord } from '../ir/is-record.js';
import { referencesOf, withReferences } from '../json-schema/schema-walk.js';
import { fingerprintOf } from './fingerprint-of.js';

/** A model as data, so that spacing, comments and the order of its keys say nothing. */
type SaidModel = { name: string; schema: unknown };

/** The models on their way in, and the ones already where they arrive. */
export type Arriving = {
    models: readonly SaidModel[];
    /** The models already there, by lowercased name: two that differ in case are one file. */
    taken: ReadonlyMap<string, SaidModel>;
    /** What the models found by their origin are called there, by the name the document gives. */
    known?: ReadonlyMap<string, string>;
};

type Candidates = Map<string, string[]>;

/** The same schema with its keys in one order, so two that say the same are walked alike. */
function sorted(value: unknown): unknown {
    if (Array.isArray(value)) {
        return value.map((each) => sorted(each));
    }

    if (!isRecord(value)) {
        return value;
    }

    return Object.fromEntries(
        Object.keys(value)
            .toSorted()
            .map((key) => [key, sorted(value[key])]),
    );
}

function renamed(schema: unknown, rename: (reference: string) => string): unknown {
    return isRecord(schema) ? withReferences(schema, rename, []) : schema;
}

function print(schema: unknown): string {
    return fingerprintOf({ schema });
}

/** Whether two schemas are the same JSON once the references of one are called by `names`. */
function same(brought: unknown, standing: unknown, names: ReadonlyMap<string, string>): boolean {
    const called = renamed(brought, (reference) => names.get(reference) ?? reference);

    return print(called) === print(standing);
}

/** What a schema says besides which models it calls. */
function shape(schema: unknown): string {
    return print(renamed(schema, () => ''));
}

/** The names a model of this name may have taken in an earlier import: itself and numbered. */
function familyOf(name: string, taken: Arriving['taken']): SaidModel[] {
    const numbered = new RegExp(`^${name.replaceAll('.', '\\.')}(-\\d+)?$`, 'i');

    return [...taken.values()].filter((each) => numbered.test(each.name));
}

/** Each model of the same shape as an arriving one, under its family of names. */
function candidatesOf({ models, taken }: Arriving): Candidates {
    return new Map(
        models.map(({ name, schema }) => {
            const blank = shape(schema);
            const alike = familyOf(name, taken).filter((each) => shape(each.schema) === blank);

            return [name, alike.map((each) => each.name)];
        }),
    );
}

/** Whether what one reference calls may be what stands where it is. */
function mayBe(reference: string, standing: string, candidates: Candidates): boolean {
    return candidates.get(reference)?.includes(standing) ?? reference === standing;
}

/** Whether every model this one calls may be the one the candidate calls in its place. */
function fits(schema: unknown, candidate: unknown, candidates: Candidates): boolean {
    const calls = referencesOf(sorted(candidate));

    return referencesOf(sorted(schema)).every((reference, at) =>
        mayBe(reference, calls[at] ?? '', candidates),
    );
}

/** Drops each candidate that calls a model the arriving one could never call. */
function narrowed({ models, taken }: Arriving, candidates: Candidates): boolean {
    let dropped = false;

    for (const { name, schema } of models) {
        const current = candidates.get(name) ?? [];
        const kept = current.filter((candidate) =>
            fits(schema, taken.get(candidate.toLowerCase())?.schema, candidates),
        );

        dropped ||= kept.length !== current.length;
        candidates.set(name, kept);
    }

    return dropped;
}

/** The first candidate of each model, of those that call exactly what the others turned out. */
function exact({ models, taken }: Arriving, candidates: Candidates): Map<string, string> {
    const chosen = new Map(
        [...candidates].flatMap(([name, [first]]) =>
            first === undefined ? [] : [[name, first] as const],
        ),
    );
    const differs = ({ name, schema }: SaidModel) => {
        const candidate = chosen.get(name);

        // A model called that comes in new takes a name nothing standing calls it by.
        const lost = referencesOf(schema).some(
            (reference) => candidates.has(reference) && !chosen.has(reference),
        );

        return (
            candidate !== undefined &&
            (lost || !same(schema, taken.get(candidate.toLowerCase())?.schema, chosen))
        );
    };

    for (let wrong = models.find(differs); wrong !== undefined; wrong = models.find(differs)) {
        chosen.delete(wrong.name);
    }

    return chosen;
}

/**
 * The model each arriving one already is, where one says the same: of the same shape, and calling
 * what the models it calls turn out to be, cycles included. The name given is the one there.
 */
export function reusedModels(arriving: Arriving): Map<string, string> {
    const { known = new Map<string, string>() } = arriving;
    const candidates = candidatesOf(arriving);

    for (const [name, there] of known) {
        candidates.set(name, [there]);
    }

    while (narrowed(arriving, candidates)) {
        // Each pass drops what the one before left without a model to call.
    }

    const chosen = exact(arriving, candidates);

    for (const name of known.keys()) {
        chosen.delete(name);
    }

    return chosen;
}
