import { SENTENCES, WORDS } from './data/lorem.js';
import { pickOne, randomBelow } from './random-below.js';

export function dynamicLoremWord(): string {
    return pickOne(WORDS);
}

export function dynamicLoremSentence(): string {
    return pickOne(SENTENCES);
}

/** Three to five sentences, none of them twice. */
export function dynamicLoremParagraph(): string {
    const left = [...SENTENCES];
    const count = 3 + randomBelow(3);
    const chosen = Array.from({ length: count }, () =>
        left.splice(randomBelow(left.length), 1).join(''),
    );

    return chosen.join(' ');
}
