import {
    exampleKeys,
    examplesApart,
    uniqueExampleName,
    type ResponseExample,
} from '@mandor/schema';

/** The answers of a level after a change, and the key of the one to look at. */
export type ResponsesChange = { responses: ResponseExample[]; key: string };

/** What a new one starts as: the refusal any request under a level may get. */
const STARTING = { body: '', contentType: 'application/json', status: '401' };

function changed(responses: ResponseExample[], at: number): ResponsesChange {
    return { responses, key: exampleKeys(responses)[at] ?? '' };
}

export function responseKeyed(
    list: readonly ResponseExample[],
    key: string,
): ResponseExample | undefined {
    return list[exampleKeys(list).indexOf(key)];
}

export function withNewResponse(list: readonly ResponseExample[], name: string): ResponsesChange {
    const made = { ...STARTING, name: uniqueExampleName(list, name) };

    return changed([...examplesApart(list), made], list.length);
}

/** A copy of one of them, right behind it. */
export function withCopiedResponse(
    list: readonly ResponseExample[],
    key: string,
    copy: string,
): ResponsesChange | null {
    const at = exampleKeys(list).indexOf(key);
    const apart = examplesApart(list);
    const original = apart[at];

    if (original === undefined) {
        return null;
    }

    const name = uniqueExampleName(list, `${original.name} ${copy}`);

    return changed(
        [...apart.slice(0, at + 1), { ...original, name }, ...apart.slice(at + 1)],
        at + 1,
    );
}

export function withRenamedResponse(
    list: readonly ResponseExample[],
    key: string,
    wanted: string,
): ResponsesChange | null {
    const at = exampleKeys(list).indexOf(key);
    const typed = wanted.trim();

    if (at === -1 || typed === '') {
        return null;
    }

    const others = list.filter((_, each) => each !== at);
    const name = uniqueExampleName(others, typed);

    return changed(
        examplesApart(list).map((response, each) =>
            each === at ? { ...response, name } : response,
        ),
        at,
    );
}

export function withoutResponse(list: readonly ResponseExample[], key: string): ResponseExample[] {
    const keys = exampleKeys(list);

    return examplesApart(list).filter((_, at) => keys[at] !== key);
}

/** One that was deleted, back where it was in the list as it stands now. */
export function withResponseBack(
    list: readonly ResponseExample[],
    response: ResponseExample,
    at: number,
): ResponsesChange {
    const place = Math.min(at, list.length);
    const name = uniqueExampleName(list, response.name);

    return changed([...list.slice(0, place), { ...response, name }, ...list.slice(place)], place);
}

export function withResponse(
    list: readonly ResponseExample[],
    key: string,
    next: ResponseExample,
): ResponseExample[] {
    const at = exampleKeys(list).indexOf(key);

    return list.map((response, each) => (each === at ? next : response));
}
