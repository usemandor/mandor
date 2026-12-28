/** Where in a thing a model is called: the word the list says and the part to open it on. */
export type UsePlace = {
    word: 'whereBody' | 'whereResponse' | 'whereHeader' | 'whereParam' | 'whereScript' | undefined;
    name: string;
    section: string | undefined;
};

type Part = { word: UsePlace['word']; section: string | undefined; named: boolean };

/** The parts of an item that call a model, by the first step of the pointer to the call. */
const PARTS: ReadonlyMap<string, Part> = new Map<string, Part>([
    ['body', { word: 'whereBody', section: 'body', named: false }],
    ['bodySchema', { word: 'whereBody', section: 'schema', named: false }],
    ['schema', { word: 'whereBody', section: 'schema', named: false }],
    ['headers', { word: 'whereHeader', section: 'headers', named: true }],
    ['query', { word: 'whereParam', section: 'params', named: true }],
    ['responseSchemas', { word: 'whereResponse', section: undefined, named: true }],
    ['examples', { word: 'whereResponse', section: undefined, named: true }],
    ['scripts', { word: 'whereScript', section: 'scripts', named: false }],
]);

/** Reads a JSON pointer to a call as the part of the thing it is in. */
export function whereOfUse(pointer: string): UsePlace {
    const [first = '', second = ''] = pointer
        .split('/')
        .slice(1)
        .map((step) => step.replaceAll('~1', '/').replaceAll('~0', '~'));
    const part = PARTS.get(first);

    if (part === undefined) {
        return { word: undefined, name: '', section: undefined };
    }

    return { word: part.word, name: part.named ? second : '', section: part.section };
}
