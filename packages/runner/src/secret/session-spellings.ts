import { answerSpellings, longestFirst, spellingsToHide } from '@mandor/vars';

import { type Spellings, sessionSpellingsKept } from './session-secrets.js';

function hiddenOf([value, known]: [string, Spellings]): readonly string[] {
    known.hidden ??= spellingsToHide([value]);

    return known.hidden;
}

function echoedOf([value, known]: [string, Spellings]): readonly string[] {
    known.echoed ??= answerSpellings([value]);

    return known.echoed;
}

/** The texts `spellingsToHide` gives for the secrets of the session, each value spelled once. */
export function sessionHidingSpellings(): readonly string[] {
    const { each, all } = sessionSpellingsKept();

    all.hidden ??= longestFirst([...each].flatMap(hiddenOf));

    return all.hidden;
}

/** The texts `answerSpellings` gives for the secrets of the session, each value spelled once. */
export function sessionAnswerSpellings(): readonly string[] {
    const { each, all } = sessionSpellingsKept();

    all.echoed ??= longestFirst([...each].flatMap(echoedOf));

    return all.echoed;
}
