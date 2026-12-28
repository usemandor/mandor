import { exampleKey } from '@mandor/schema';
import type { ArrivalPart } from '@mandor/shell';

/** Where a call to a model stands in a thing, as what has to be shown to reach it. */
export type UseSpot = {
    /** The section of the tab of the thing, or of the request an example keeps. */
    section?: string | undefined;
    /** What each strip of tabs below that section shows. */
    strips?: Readonly<Record<string, string>> | undefined;
    part: ArrivalPart;
    /** The row of a table, by its key, or the moment of a script. */
    row?: string | undefined;
    /** The field of a schema the call hangs from. */
    after?: string | undefined;
    /** The name of the example of a request the call is written in. */
    example?: string | undefined;
};

type Reader = (steps: readonly string[]) => UseSpot | undefined;

/** What a response shows of the step after its name: its headers, or else its schema. */
const ANSWERS: Readonly<Record<string, { shown: string; part: ArrivalPart }>> = {
    headers: { shown: 'headers', part: 'response-headers' },
    schema: { shown: 'schema', part: 'response-schema' },
};

/** The parts a request, a folder or a message keeps a call in, by the first step to it. */
const SENT: ReadonlyMap<string, Reader> = new Map<string, Reader>([
    ['body', ([, name]) => ({ section: 'body', part: 'fields', row: name })],
    ['bodySchema', () => ({ section: 'schema', part: 'schema' })],
    // A message keeps its schema in its sheet, which shows the text only while it is written.
    [
        'schema',
        () => ({
            section: 'schema',
            strips: { sheet: 'schema', 'sheet-mode': 'write' },
            part: 'schema',
        }),
    ],
    ['headers', ([name]) => ({ section: 'headers', part: 'headers', row: name })],
    ['query', ([key]) => ({ section: 'params', part: 'query', row: key })],
    // A connection writes the query it dials with under another word.
    ['params', ([key]) => ({ section: 'params', part: 'query', row: key })],
    ['pathParams', ([key]) => ({ section: 'params', part: 'path', row: key })],
    [
        'scripts',
        ([event = '']) => ({
            section: 'scripts',
            strips: { scripts: event },
            part: 'script',
            row: event,
        }),
    ],
]);

/** One of the responses a collection or a folder writes for what hangs from it. */
function commonResponse([name = '', step = '', header]: readonly string[]): UseSpot | undefined {
    const answer = ANSWERS[step];

    return answer === undefined
        ? undefined
        : {
              section: 'responses',
              strips: {
                  'folder-response': exampleKey(name),
                  'folder-response-section': answer.shown,
              },
              part: answer.part,
              row: header,
          };
}

/** An example of a request: what it answers, or what it keeps changed of the request. */
function example([name = '', step = '', ...rest]: readonly string[]): UseSpot | undefined {
    const answer = ANSWERS[step];

    if (step === 'request') {
        const [first = '', ...after] = rest;
        const sent = SENT.get(first)?.(after);

        return sent === undefined ? undefined : { ...sent, example: name };
    }

    return answer === undefined
        ? undefined
        : { strips: { example: answer.shown }, part: answer.part, row: rest[0], example: name };
}

const PARTS: ReadonlyMap<string, Reader> = new Map<string, Reader>([
    ...SENT,
    ['responses', commonResponse],
    ['examples', example],
]);

/** Where a JSON pointer to a call takes, and `undefined` when no part of a tab paints it. */
export function spotOfPointer([first = '', ...rest]: readonly string[]): UseSpot | undefined {
    return PARTS.get(first)?.(rest);
}
