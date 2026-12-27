import { answerSpellings, spellingsToHide } from '@mandor/vars';

import { sessionSecrets } from './session-secrets.js';
import { createSpellingIndex, type SpellingIndex } from './spelling-index.js';

/** An index of the session, the list of values it was made from and how many of them it holds. */
type Fed = { of: readonly string[]; taken: number; index: SpellingIndex };

type Spell = (values: readonly string[]) => readonly string[];

function createFed(): Fed {
    return { of: [], taken: 0, index: createSpellingIndex() };
}

const hidden = createFed();
const answered = createFed();

/** The index with the values met since it was last asked for, each spelled once. */
function caughtUp(fed: Fed, spell: Spell): SpellingIndex {
    const values = sessionSecrets();

    // Another list: the session forgot the one this was made from.
    if (values !== fed.of) {
        Object.assign(fed, createFed(), { of: values });
    }

    for (const spelling of values.slice(fed.taken).flatMap((value) => spell([value]))) {
        fed.index.add(spelling);
    }

    fed.taken = values.length;

    return fed.index;
}

/** What `spellingsToHide` gives for the secrets of the session. */
export function sessionHidingIndex(): SpellingIndex {
    return caughtUp(hidden, spellingsToHide);
}

/** What `answerSpellings` gives for the secrets of the session. */
export function sessionAnswerIndex(): SpellingIndex {
    return caughtUp(answered, answerSpellings);
}
