import { targetOf } from './reference-loops.js';

/** What of a schema counts, told without following its references: its own size and them. */
export type Reading = (schema: unknown) => { own: number; references: string[] };

/** A model being sized: what is its own, and the models it cites, sized before it is. */
type Open = { reference: string; own: number; references: string[]; next: number };

/**
 * How large a schema comes to with each of its references written out in place, however many ways
 * lead to the same model: worked out model by model, so that no way is walked. A loop adds nothing
 * on its way back.
 */
export function unrolledSizes(
    root: Record<string, unknown>,
    reading: Reading,
): (schema: unknown) => number {
    const known = new Map<string, number>();

    function total(own: number, references: readonly string[]): number {
        // Each of them is sized or being sized by now, at nothing on the way back of a loop.
        return references.reduce((size, each) => size + Number(known.get(each)), own);
    }

    function opened(reference: string): Open {
        known.set(reference, 0);

        return { reference, ...reading(targetOf(reference, root)), next: 0 };
    }

    /** Sizes a model and what it reaches, without recursion: no chain of them is too deep. */
    function settle(first: string): void {
        const open = [opened(first)];

        for (let top = open.at(-1); top !== undefined; top = open.at(-1)) {
            const cited = top.references[top.next];

            top.next += 1;

            // Every model it cites is sized by now, so it is too.
            if (cited === undefined) {
                known.set(top.reference, total(top.own, top.references));
                open.pop();
                continue;
            }

            if (!known.has(cited)) {
                open.push(opened(cited));
            }
        }
    }

    return (schema) => {
        const { own, references } = reading(schema);

        for (const each of references.filter((cited) => !known.has(cited))) {
            settle(each);
        }

        return total(own, references);
    };
}
