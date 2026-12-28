import { pathPlaceholdersOf } from '@mandor/vars';

/** A path with the names Mandor cannot read written as it can, and what each name is now. */
type ReadablePath = { url: string; named: (name: string) => string };

/** How a notation writes its params: which names open one in a segment, and with another name. */
type Notation = {
    namesIn: (segment: string) => string[];
    renamed: (segment: string, named: (name: string) => string) => string;
};

/** A segment that is `:` and a name, whole: what Postman, Bruno and Insomnia read as one param. */
const COLON: Notation = {
    namesIn: (segment) => (segment.startsWith(':') ? [segment.slice(1)] : []),
    renamed: (segment, named) =>
        segment.startsWith(':') ? `:${named(segment.slice(1))}` : segment,
};

const BRACED = /(?<!\{)\{([^{}]+)\}(?!\})/gu;

/** A segment that opens with `{name}`, where OpenAPI writes params. */
const BRACES: Notation = {
    namesIn: (segment) =>
        opensBraced(segment)
            ? Array.from(segment.matchAll(BRACED), ([, name]) => String(name))
            : [],
    renamed: (segment, named) =>
        opensBraced(segment)
            ? segment.replace(BRACED, (_braced, name: string) => `{${named(name)}}`)
            : segment,
};

function opensBraced(segment: string): boolean {
    return segment.startsWith('{') && !segment.startsWith('{{');
}

function readsWhole(name: string): boolean {
    return pathPlaceholdersOf(`/:${name}`)[0] === name;
}

/** `user.id` is `user_id`; a name that starts with no letter gets a `_` in front. */
function spelled(name: string): string {
    const clean = name.replace(/[^\p{L}\p{M}\p{N}_-]/gu, '_');

    return /^[\p{L}_]/u.test(clean) ? clean : `_${clean}`;
}

function freeName(wanted: string, taken: ReadonlySet<string>): string {
    let candidate = wanted;

    for (let count = 2; taken.has(candidate); count += 1) {
        candidate = `${wanted}_${String(count)}`;
    }

    return candidate;
}

/**
 * The name of a path param never travels, so one the document gave that a `:name` cannot say is
 * written with one it can, none another param of the path has.
 */
function readablePath(url: string, names: readonly string[], notation: Notation): ReadablePath {
    const end = url.search(/[?#]/u);
    const path = end === -1 ? url : url.slice(0, end);
    const segments = path.split('/');
    const written = new Set(segments.flatMap((segment) => notation.namesIn(segment)));
    const taken = new Set([...names, ...pathPlaceholdersOf(url), ...written]);
    const renames = new Map<string, string>();

    for (const name of names.filter((each) => written.has(each) && !readsWhole(each))) {
        const next = freeName(spelled(name), taken);

        taken.add(next);
        renames.set(name, next);
    }

    const named = (name: string) => renames.get(name) ?? name;

    return {
        url: `${segments.map((segment) => notation.renamed(segment, named)).join('/')}${url.slice(path.length)}`,
        named,
    };
}

/** A url that writes its path params `:name`, the names of its rows made readable. */
export function readableColonPath(url: string, names: readonly string[]): ReadablePath {
    return readablePath(url, names, COLON);
}

/** A path that writes its params `{name}`, the names of its parameters made readable. */
export function readableBracedPath(path: string, names: readonly string[]): ReadablePath {
    return readablePath(path, names, BRACES);
}
