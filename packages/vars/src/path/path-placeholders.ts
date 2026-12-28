/** What a name of a param goes on with: letters, digits and `_`; a `-` may join them too. */
const WORD = String.raw`\p{L}\p{M}\p{N}_`;

/** A name starts with a letter or `_`, and leaves the `-` that only parts it from the next one. */
const PARAM_NAME = String.raw`[\p{L}_](?:[${WORD}-]*?(?=-:)|[${WORD}-]*)`;

/**
 * A `:name`: it ends where a name cannot go on, and is none glued to a `{{variable}}`, which
 * would be part of the name once resolved. One glued to a word or to another `:` is text.
 */
const PLACEHOLDER = new RegExp(
    String.raw`(?<![${WORD}:]):(${PARAM_NAME})(?=-:|(?![${WORD}-]|\{\{))`,
    'gu',
);

/**
 * Only a segment that opens with a `:name` holds params, as many as it writes (`:lat,:lng`,
 * `:name.:ext`), so `/things:batch` and `/a::b` stay the text they are.
 */
const OPENING = new RegExp(`^/${PLACEHOLDER.source}`, 'u');

/** Each segment of a path behind its `/`; what stands before the first one is no segment. */
const SEGMENT = /\/[^/]*/gu;

/** Every piece of a path, what stands before its first `/` included. */
const PIECE = /\/?[^/]*/gu;

/** A `{name}` with single braces, as OpenAPI writes a parameter: `{{name}}` is a variable. */
const BRACED = /(?<!\{)\{([^{}/]+)\}(?!\})/g;

/** Where the path of a url starts and ends: after the authority, before the query or fragment. */
const PATH_OF_URL = /^((?:[a-z][a-z0-9+.-]*:\/\/[^/?#]*)?)([^?#]*)(.*)$/is;

/** What answers for one placeholder: its name, itself as written and where in the url it starts. */
export type ReplacePlaceholder = (name: string, placeholder: string, from: number) => string;

/** Rewrites the path of a url alone, told where in the url that path starts. */
function withinPath(url: string, rewrite: (path: string, start: number) => string): string {
    // The pattern matches every string, so the callback always runs and no fallback is needed.
    return url.replace(
        PATH_OF_URL,
        (_all, head: string, path: string, tail: string) =>
            `${head}${rewrite(path, head.length)}${tail}`,
    );
}

/** The params of one segment, told where in the url the segment starts. */
function mapSegment(segment: string, from: number, replace: ReplacePlaceholder): string {
    if (!OPENING.test(segment)) {
        return segment;
    }

    return segment.replace(PLACEHOLDER, (placeholder, name: string, at: number) =>
        replace(name, placeholder, from + at),
    );
}

/**
 * Replaces each `:name` of the path of the url with what `replace` answers for it, which gets the
 * placeholder itself to answer with when it has nothing to put. The host, the query and the
 * fragment are not the path, so what looks like one there stays as written.
 */
export function mapPathPlaceholders(url: string, replace: ReplacePlaceholder): string {
    return withinPath(url, (path, start) =>
        path.replace(SEGMENT, (segment, at: number) => mapSegment(segment, start + at, replace)),
    );
}

/** The names a segment is read with, as many times as it writes them. */
function namesOfSegment(segment: string): string[] {
    const names: string[] = [];

    mapSegment(segment, 0, (name, placeholder) => {
        names.push(name);

        return placeholder;
    });

    return names;
}

/**
 * One segment in the notation of Mandor: its `{name}` are params when, written `:name`, the
 * segment reads back exactly those; else they are what a variable is, `{{name}}`.
 */
function colonSegment(segment: string): string {
    const braced = [...segment.matchAll(BRACED)].map(([, name]) => name);
    const colon = segment.replace(BRACED, ':$1');
    const read = namesOfSegment(colon);
    const alike = braced.every((name) => name !== undefined && read.includes(name));

    return alike ? colon : segment.replace(BRACED, '{{$1}}');
}

/**
 * A url that writes its path as OpenAPI does, in the notation of Mandor: the `{name}` of a segment
 * that opens with one are params (`{lat},{lng}`), and any other stands for a piece of one.
 */
export function colonPathOfBraces(url: string): string {
    return withinPath(url, (path) => path.replace(PIECE, colonSegment));
}

/** Where one placeholder of the path stands in the url, from its first mark to past its last. */
export type PathSpot = { name: string; from: number; to: number };

/** Every placeholder of the path, in the order the url says them, as many times as it does. */
export function pathPlaceholderSpotsOf(url: string): PathSpot[] {
    const spots: PathSpot[] = [];

    mapPathPlaceholders(url, (name, placeholder, from) => {
        spots.push({ name, from, to: from + placeholder.length });

        return placeholder;
    });

    return spots;
}

/** The names the path of a url asks for, each once, in the order the path says them. */
export function pathPlaceholdersOf(url: string): string[] {
    return [...new Set(pathPlaceholderSpotsOf(url).map(({ name }) => name))];
}
