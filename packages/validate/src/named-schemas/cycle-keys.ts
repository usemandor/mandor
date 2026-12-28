import { namedRefsIn } from './named-refs.js';
import { declaredDraft, type NamedSchemas, schemaValueOf } from './reached-models.js';

/**
 * What the verdict over a schema depends on, when the schema is one of the models it reaches and
 * so one of a cycle: every member of it that declares the same draft is judged over the very same
 * schemas, so judging one judges them all. Nothing for any other schema.
 */
export function cycleKeys(named: NamedSchemas): (text: string) => string | undefined {
    const calls = new Map<string, string[]>();

    function callsOf(name: string): string[] {
        const known = calls.get(name) ?? namedRefsIn(named.get(name) ?? '');

        calls.set(name, known);

        return known;
    }

    return (text) => {
        const reached = new Set(namedRefsIn(text));

        // A set walked while it grows: what a model calls is followed after it.
        for (const name of reached) {
            for (const next of callsOf(name)) {
                reached.add(next);
            }
        }

        const names = [...reached].toSorted();

        if (!names.some((name) => named.get(name) === text)) {
            return undefined;
        }

        return JSON.stringify([declaredDraft(schemaValueOf(text))?.name, names]);
    };
}
