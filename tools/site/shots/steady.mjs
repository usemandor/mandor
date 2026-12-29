/**
 * What a window writes that is never the same twice: how long something took, the hour, the day,
 * an id made on the spot. Each kind is rewritten by its place among its own kind, so two runs
 * read the same. The function travels to the page as text, so it takes everything it needs.
 */
export function steadyText(text, seen, values) {
    const RULES = [
        [/(?<![\d.])\d+(?:[.,]\d+)?\s?ms\b/gu, 'ms'],
        [/(?<![\d:])\d{1,2}:\d{2}:\d{2}\.\d{3}(?![\d:])/gu, 'stamp'],
        [/(?<![\d:])\d{1,2}:\d{2}:\d{2}(?![\d:.])(?! GMT)/gu, 'clock'],
        [/(?<=· )00:\d{2}(?![\d:])/gu, 'elapsed'],
        [/(?<![\d:.])(?!00:)\b\d{1,2}:\d{2}(?![\d:])/gu, 'time'],
        // The half of the day is rewritten on its own: each language writes it or leaves it out.
        [/(?<=10:42\s?)PM\b/gu, 'half'],
        [/(?<=10:42\s?)p\.\s?m\./gu, 'medio'],
        [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gu, 'uuid'],
        [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{2,3}(?=\.\.\.|…)/gu, 'uuid'],
        [/\b(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, [A-Z][a-z]+ \d{1,2}\b/gu, 'day'],
        [
            /\b(?:lunes|martes|miércoles|jueves|viernes|sábado|domingo), \d{1,2} de [a-z]+\b/giu,
            'día',
        ],
    ];

    function written(kind, at) {
        const list = values[kind];

        return list[at % list.length];
    }

    return RULES.reduce(
        (current, [pattern, kind]) =>
            current.replace(pattern, () => {
                const at = seen[kind] ?? 0;

                seen[kind] = at + 1;

                return written(kind, at);
            }),
        text,
    );
}

/** A clock that runs backwards, as a list read from the newest does. */
function countdown(from, length) {
    return Array.from({ length }, (_, at) => `10:42:${String(from - at).padStart(2, '0')}`);
}

/** What each kind reads as; a scene names its own list where the default would not tell its story. */
export const STEADY_VALUES = {
    ms: ['14 ms'],
    clock: countdown(40, 40),
    stamp: ['10:42:39.120'],
    elapsed: ['00:08'],
    time: ['10:42'],
    half: ['AM'],
    medio: ['a. m.'],
    uuid: ['7e0f768e-abe0-436d-9b28-49c1b2d3e4f5'],
    day: ['Tuesday, December 1'],
    día: ['martes, 1 de diciembre'],
};
