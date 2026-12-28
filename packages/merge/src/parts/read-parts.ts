import { parseYaml } from '../yaml/parse-yaml.js';
import type { FilePart, PartLine } from './file-part.js';
import { isEntries, renderValue, textLines } from './render-value.js';

/** A `secret` key that is not `false`, in a line of its own or in braces. */
const MARKS_A_SECRET = /(?:^|[\s{,])(["']?)secret\1[ \t]*:(?!\s*false(?![^\s,}\]#]))/im;

/** A body with text reads as its type and then the text itself, with no key in front. */
function bodyLines(value: unknown): PartLine[] {
    if (!isEntries(value) || typeof value['content'] !== 'string') {
        return renderValue(value, 'body');
    }

    const { content, ...rest } = value;

    return [...renderValue(rest, 'body'), ...textLines(content)];
}

/** The method and the url are one place to the person: the line the request goes to. */
function addressLines(file: Record<string, unknown>): PartLine[] {
    const address = [file['method'], file['url']].filter((part) => typeof part === 'string');

    return [{ text: address.join(' ') }];
}

type PartReader = (file: Record<string, unknown>) => FilePart;

function addressPart(file: Record<string, unknown>): FilePart {
    return { name: 'url', lines: addressLines(file) };
}

/** The keys that do not read as a part of their own name with their value under it. */
const PART_READERS = new Map<string, PartReader>([
    ['url', addressPart],
    ['method', addressPart],
    ['body', (file) => ({ name: 'body', lines: bodyLines(file['body']) })],
]);

/** Whether a key reads as a part of its own name with its value under it, as any list of rows does. */
export function readsAsItsValue(key: string): boolean {
    return !PART_READERS.has(key);
}

function partOf(file: Record<string, unknown>, key: string): FilePart {
    const reader = PART_READERS.get(key);

    return reader === undefined ? { name: key, lines: renderValue(file[key], key) } : reader(file);
}

/** The file as the values it holds, or nothing when it does not read as a map of YAML. */
function valuesOf(text: string): Record<string, unknown> | undefined {
    const document = parseYaml(text);

    if (document.errors.length > 0) {
        return undefined;
    }

    try {
        const values: unknown = document.toJS();

        return isEntries(values) ? values : undefined;
    } catch {
        return undefined;
    }
}

/** The values of a file as its parts, in the order it holds them. */
export function partsOfValues(file: Record<string, unknown>): FilePart[] {
    const parts = Object.keys(file).map((key) => partOf(file, key));

    return parts.filter((part, at) => parts.findIndex((each) => each.name === part.name) === at);
}

/**
 * A file that does not read by parts shows its own text. One that marks a secret shows nothing
 * of it: which of its values must stay on this machine cannot be told apart.
 */
function asWritten(text: string): FilePart[] {
    const lines: PartLine[] = MARKS_A_SECRET.test(text)
        ? [{ text: '', secret: true }]
        : textLines(text);

    return [{ name: 'content', lines }];
}

/**
 * A file of the repo as parts a person reads, never as YAML: the url, the headers, the body, the
 * variables… `path` says what the text is; a file that is not there has no parts.
 */
export function readParts(path: string, text: string | null): FilePart[] {
    if (text === null) {
        return [];
    }

    if (path.endsWith('.md')) {
        return [{ name: 'content', lines: textLines(text) }];
    }

    const file = path.endsWith('.yaml') ? valuesOf(text) : undefined;

    if (file === undefined) {
        return asWritten(text);
    }

    return partsOfValues(file);
}
