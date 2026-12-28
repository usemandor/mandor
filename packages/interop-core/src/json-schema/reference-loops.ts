import { asRecord } from './node-access.js';
import { sampledReferences } from './sampled-schema.js';
import { pointerOf, type Schema } from './schema-walk.js';

/** What a reference into `root` points at; nothing for one that leads nowhere in it. */
export function targetOf(reference: string, root: Record<string, unknown>): Schema {
    const steps = pointerOf(reference) ?? [];

    return steps.reduce<Schema>((at, step) => asRecord(at[step]), steps.length === 0 ? {} : root);
}

export type ReferenceLoops = {
    /** A model that cites itself, on its own or through others. */
    recursive: (reference: string) => boolean;
    /** Whether a sample of this schema can come to such a model. */
    reachedBy: (schema: unknown) => boolean;
    /** Two models that cite each other, however far apart. */
    together: (one: string, other: string) => boolean;
};

/** Read once per document: every schema of it asks the same questions of the same models. */
const READ = new WeakMap<Record<string, unknown>, ReferenceLoops>();

/** Which references of a document close a loop, as far as a sample follows them. */
export function referenceLoops(root: Record<string, unknown>): ReferenceLoops {
    const loops = READ.get(root) ?? loopsIn(root, sampledReferences);

    READ.set(root, loops);

    return loops;
}

/** The loops of the references `referencesIn` finds in what each one points at. */
export function loopsIn(
    root: Record<string, unknown>,
    referencesIn: (node: unknown) => string[],
): ReferenceLoops {
    const linked = new Map<string, string[]>();
    const reached = new Map<string, Set<string>>();

    function links(reference: string): string[] {
        const known = linked.get(reference) ?? referencesIn(targetOf(reference, root));

        linked.set(reference, known);

        return known;
    }

    function reach(reference: string): Set<string> {
        const known = reached.get(reference);

        if (known !== undefined) {
            return known;
        }

        // A set visits what is added to it while it is walked, so this reaches everything once.
        const found = new Set(links(reference));

        for (const next of found) {
            links(next).forEach((each) => found.add(each));
        }

        reached.set(reference, found);

        return found;
    }

    function recursive(reference: string): boolean {
        return reach(reference).has(reference);
    }

    return {
        recursive,
        reachedBy: (schema) =>
            referencesIn(schema).some((each) => [each, ...reach(each)].some(recursive)),
        together: (one, other) => reach(one).has(other) && reach(other).has(one),
    };
}
