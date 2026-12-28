import { resolveFile } from '../choice/resolve-file.js';
import { pickedValue } from '../choice/settle-conflict.js';
import type { FileInput } from '../file/merge-file.js';
import { composeText, type Pick } from '../text/compose-text.js';
import type { Decision } from '../value/merge-conflict.js';
import type { ClashUnit, Question } from './clash-units.js';

/** The side kept of each unit, by its id. */
export type Picks = Readonly<Record<string, Pick>>;

type Chosen = Extract<Decision, { pick: unknown } | { text: unknown }>;

/** A question asked whole is picked by its own id; a clash of a text, by the number after it. */
function decisionOf({ conflict, text }: Question, picks: Picks): Chosen {
    if (text === undefined) {
        return { pick: picks[conflict.id] ?? 'ours' };
    }

    return {
        text: composeText(
            text.chunks,
            (clash) => picks[`${conflict.id}#${String(clash)}`] ?? 'ours',
        ),
    };
}

/** The value a question takes with these sides. */
export function valueWith(question: Question, picks: Picks): unknown {
    const decision = decisionOf(question, picks);

    return 'text' in decision ? decision.text : pickedValue(question.conflict, decision.pick);
}

/**
 * The text the file has with those sides kept, and ours in every unit nobody answered. What a
 * person is shown as the result is this text, and it is the one written.
 */
export function textWith(
    input: FileInput,
    units: readonly ClashUnit[],
    picks: Picks,
): string | null {
    // One unit answers for its question: a text is composed once, not once per clash in it.
    const asked = new Map(units.map((unit) => [unit.conflict.id, unit]));
    const decisions = Object.fromEntries(
        [...asked].map(([id, unit]) => [id, decisionOf(unit, picks)]),
    );

    return resolveFile(input, decisions).text;
}
