/** A request url as a document says it: what goes before the path, and the path itself. */
export type SplitUrl = {
    /** The scheme and the authority as written; empty for a url that is a path on its own. */
    head: string;
    /** The path with a `/` of its own and each `{{name}}` of it as `{name}`. */
    path: string;
    /** The variables the path is written with, once each, in the order they come. */
    pathVariables: string[];
};

const PLACEHOLDER = /\{\{([^\s{}]+)\}\}/gu;

/** A variable glued to a word, as `{{baseUrl}}pets`: the word is already the path. */
const GLUED = /^\{\{[^\s{}]+\}\}(?=[\p{L}\p{N}_])/u;

const SCHEMED = /^[a-z][a-z0-9+.-]*:\/\/[^/]*/iu;

/** A url of one word that names a machine: a dot, a port or `localhost`. */
const HOST = /^localhost$|[.:]/iu;

/**
 * Splits a url where its path starts. The query and the fragment are the rows' business. A url
 * that names a scheme is cut at the first `/` after its authority; one without it, as the sender
 * reads it (`http://` in front), at its first `/`, so whatever stands before is the host. With no
 * `/` at all, a url that opens with a variable or names a machine is all server, and one single
 * word stays the path it always was.
 */
export function splitUrl(url: string): SplitUrl {
    // Each placeholder keeps its length and loses the marks a url is cut by.
    const mask = url.replace(PLACEHOLDER, (found) => 'v'.repeat(found.length));
    const query = mask.search(/[?#]/u);
    const end = query === -1 ? url.length : query;
    const rest = url.slice(0, end);
    const length = headLengthOf(rest, mask.slice(0, end));
    const after = rest.slice(length);
    const path = after.startsWith('/') ? after : `/${after}`;
    const names = [...path.matchAll(PLACEHOLDER)].map((match) => match[1] ?? '');

    return {
        head: rest.slice(0, length),
        path: path.replace(PLACEHOLDER, '{$1}'),
        pathVariables: [...new Set(names)],
    };
}

/** How much of the url comes before its path; `mask` is the url with its placeholders filled in. */
function headLengthOf(rest: string, mask: string): number {
    const schemed = SCHEMED.exec(mask)?.[0];

    if (schemed !== undefined) {
        return schemed.length;
    }

    const glued = GLUED.exec(rest)?.[0];

    if (glued !== undefined) {
        return glued.length;
    }

    const slash = mask.indexOf('/');

    if (slash !== -1) {
        return slash;
    }

    return rest.startsWith('{{') || HOST.test(rest) ? rest.length : 0;
}
