import { SCRIPT_EVENTS } from '@mandor/schema';

import { spotOfPointer, type UseSpot } from './spot-of-pointer.js';

type ScriptWord = `whereScript-${(typeof SCRIPT_EVENTS)[number]}`;

/** What the list says of a place where a model is called. */
export type UseWord =
    | 'whereBody'
    | 'whereField'
    | 'whereHeader'
    | 'whereParam'
    | 'wherePath'
    | 'whereResponse'
    | ScriptWord;

/** One place of a thing that calls a model. */
export type UsePlace = {
    word: UseWord | undefined;
    name: string;
    spot: UseSpot | undefined;
};

type Part = { word: UseWord; named: boolean };

/** What each part of a thing reads as, by the first step of the pointer to the call. */
const PARTS: ReadonlyMap<string, Part> = new Map<string, Part>([
    ['body', { word: 'whereBody', named: false }],
    ['bodySchema', { word: 'whereBody', named: false }],
    ['schema', { word: 'whereBody', named: false }],
    ['headers', { word: 'whereHeader', named: true }],
    ['query', { word: 'whereParam', named: true }],
    ['params', { word: 'whereParam', named: true }],
    ['pathParams', { word: 'wherePath', named: true }],
    ['responseSchemas', { word: 'whereResponse', named: true }],
    ['responses', { word: 'whereResponse', named: true }],
    ['examples', { word: 'whereResponse', named: true }],
    // A script says the moment it runs at: a thing with two has two places.
    ...SCRIPT_EVENTS.map((event): [string, Part] => [
        `scripts/${event}`,
        { word: `whereScript-${event}`, named: false },
    ]),
]);

/** Reads a JSON pointer to a call as the part of the thing it is in. */
export function whereOfUse(pointer: string): UsePlace {
    const steps = pointer
        .split('/')
        .slice(1)
        .map((step) => step.replaceAll('~1', '/').replaceAll('~0', '~'));
    const [first = '', second = ''] = steps;
    // Only a script is keyed by its second step too: nothing else has a part two steps long.
    const part = PARTS.get(`${first}/${second}`) ?? PARTS.get(first);
    const spot = spotOfPointer(steps);

    if (part === undefined) {
        return { word: undefined, name: '', spot };
    }

    return { word: part.word, name: part.named ? second : '', spot };
}
