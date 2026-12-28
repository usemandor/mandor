import { type InteropParameterPlace, isRecord } from '@mandor/interop-core';

import { textOf } from './parameter-value.js';

/** The mark a style opens with and puts between its parts, and whether it names them. */
type Style = { mark: string; named: boolean };

/** The styles that write more than the value, as the URI templates of RFC 6570 do: a path's alone. */
const MARKED: Readonly<Partial<Record<InteropParameterPlace, Record<string, Style>>>> = {
    path: {
        label: { mark: '.', named: false },
        matrix: { mark: ';', named: true },
    },
};

type Parameter = {
    name: string;
    place: InteropParameterPlace;
    style: string;
    explode: boolean;
};

/** A key of an object, or the name of the parameter, and the text said under it. */
type Part = { key: string; text: string };

/** The value as a label or a matrix path parameter writes it; nothing of any other one. */
export function markedPathText(
    value: unknown,
    { name, place, style, explode }: Parameter,
): string | undefined {
    const marked = MARKED[place]?.[style];

    if (marked === undefined || value === undefined) {
        return undefined;
    }

    const parts = partsOf(value, name);

    if (parts.length === 0) {
        return '';
    }

    const keyed = isRecord(value);
    const said = explode
        ? explodedOf(parts, marked.named || keyed, marked.named)
        : [namedText(name, joinedOf(parts, keyed), marked.named)];

    return `${marked.mark}${said.join(marked.mark)}`;
}

/** A part for each key of an object, or for each item under the name. */
function partsOf(value: unknown, name: string): Part[] {
    if (isRecord(value)) {
        return Object.entries(value).map(([key, item]) => ({ key, text: textOf(item) }));
    }

    return [value].flat().map((item) => ({ key: name, text: textOf(item) }));
}

/** Each part by itself: under its key where the style names it or the value has keys. */
function explodedOf(parts: Part[], keyed: boolean, named: boolean): string[] {
    return parts.map(({ key, text }) => {
        if (!keyed) {
            return text;
        }

        return named ? namedText(key, text, named) : `${key}=${text}`;
    });
}

function joinedOf(parts: Part[], keyed: boolean): string {
    return parts.flatMap(({ key, text }) => (keyed ? [key, text] : [text])).join(',');
}

/** The text under its name where the style says it: the name alone when there is no text. */
function namedText(name: string, text: string, named: boolean): string {
    if (!named) {
        return text;
    }

    return text === '' ? name : `${name}=${text}`;
}
