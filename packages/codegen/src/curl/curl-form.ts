import type { CurlNotice, RequestBody, RequestFormField } from '@mandor/schema';

import type { CurlFile, FormPart } from './curl-body-part.js';
import { CurlParseError } from './curl-parse-error.js';
import { fileNameOf } from './file-name-of.js';

/** Where the modifiers of a value start: curl takes spaces after the `;` and any case. */
const MODIFIER = /;(?=\s*(?:type|filename|headers|encoder)=)/i;
const NAMED_MODIFIER = /;\s*(type|filename|headers|encoder)=/gi;
const QUOTED_STRING = /"(?:\\.|[^"\\])*"/g;
/** A value between double quotes runs to its closing one; `\\"` and `\\\\` are that character. */
const QUOTED = /^"((?:\\.|[^"\\])*)"/;

/** The word a value starts with, whether it came between quotes, and what follows it. */
type Word = { text: string; quoted: boolean; modifiers: string };

/** What each modifier sets that a field of a request cannot hold, by the notice that says it. */
const LOSS_OF_MODIFIER: ReadonlyMap<string, CurlNotice['code']> = new Map([
    ['filename', 'formPartName'],
    ['headers', 'formPartHeaders'],
    ['encoder', 'formPartEncoder'],
]);

function textField(key: string, value: string): RequestFormField {
    return { key, value, enabled: true, kind: 'text' };
}

// A file becomes a file field with no file: each person chooses their own in the app, and the
// notice names the one the command had.
function fileField(key: string, path: string, notices: CurlNotice[]): RequestFormField {
    notices.push({ code: 'formFileCopy', subject: fileNameOf(path) });

    return { key, value: '', enabled: true, kind: 'file' };
}

function wordOf(raw: string): Word {
    const [written, quoted] = QUOTED.exec(raw) ?? [];

    if (written !== undefined && quoted !== undefined) {
        const text = quoted.replace(/\\([\\"])/g, '$1');

        return { text, quoted: true, modifiers: raw.slice(written.length) };
    }

    const [text = ''] = raw.split(MODIFIER, 1);

    return { text, quoted: false, modifiers: raw.slice(text.length) };
}

/** A notice for each thing the modifiers set on the field `subject`, once each. */
function lossesOf(modifiers: string, subject: string): CurlNotice[] {
    const bare = modifiers.replace(QUOTED_STRING, '""');
    const named = new Set(
        [...bare.matchAll(NAMED_MODIFIER)].map((match) => String(match[1]).toLowerCase()),
    );

    return [...named].flatMap((name) => {
        const code = LOSS_OF_MODIFIER.get(name);

        return code === undefined ? [] : [{ code, subject }];
    });
}

/**
 * What `type=` says, as curl sends it: its parameters included, up to the next modifier. The
 * last one wins, and one written inside a quoted name is no modifier.
 */
function typeOf(modifiers: string): string | undefined {
    const bare = modifiers.replace(QUOTED_STRING, (quoted) => '"'.repeat(quoted.length));
    const named = [...bare.matchAll(NAMED_MODIFIER)];
    const at = named.findLastIndex((match) => match[1]?.toLowerCase() === 'type');
    const found = named[at];

    if (found === undefined) {
        return undefined;
    }

    const written = modifiers.slice(found.index + found[0].length, named[at + 1]?.index);
    const type = written.replace(/[\s;]+$/u, '').trim();

    return type === '' ? undefined : type;
}

/** The field with what its modifiers set on it; what it cannot hold is said. */
function modified(field: RequestFormField, word: Word, notices: CurlNotice[]): RequestFormField {
    const contentType = typeOf(word.modifiers);

    notices.push(...lossesOf(word.modifiers, field.key));

    return contentType === undefined ? field : { ...field, contentType };
}

/** What reading the fields takes in, and what it says on the way. */
type FormReading = {
    contents: ReadonlyMap<string, string>;
    notices: CurlNotice[];
    files: CurlFile[];
};

/** `name=<file` sends the text of the file: a field once it was read, else what is left out. */
function contentField(word: Word, key: string, reading: FormReading): RequestFormField | null {
    const path = word.text.slice(1);
    const content = reading.contents.get(path);

    reading.files.push({ field: key, path, as: 'text' });

    if (content === undefined) {
        reading.notices.push({ code: 'formFileContent', subject: key });

        return null;
    }

    return modified(textField(key, content), word, reading.notices);
}

function fieldOf(part: FormPart, reading: FormReading): RequestFormField | null {
    const equals = part.value.indexOf('=');

    // The error names the long option, whichever way it was written; a form kind is that name.
    if (equals < 0) {
        throw new CurlParseError('syntax', `--${part.kind}`);
    }

    const key = part.value.slice(0, equals);
    const raw = part.value.slice(equals + 1);

    if (part.kind === 'form-string') {
        return textField(key, raw);
    }

    const file = raw.startsWith('@');
    const word = wordOf(file ? raw.slice(1) : raw);

    if (!file && !word.quoted && word.text.startsWith('<')) {
        return contentField(word, key, reading);
    }

    if (!file) {
        return modified(textField(key, word.text), word, reading.notices);
    }

    reading.files.push({ field: key, path: word.text, as: 'bytes' });

    return modified(fileField(key, word.text, reading.notices), word, reading.notices);
}

/** The fields of `-F` and `--form-string`, in order, the files they name and what is left out. */
export function formBody(
    parts: readonly FormPart[],
    contents: ReadonlyMap<string, string> = new Map(),
): { body: RequestBody; notices: CurlNotice[]; files: CurlFile[] } {
    const reading: FormReading = { contents, notices: [], files: [] };
    const fields: RequestFormField[] = [];

    for (const part of parts) {
        const field = fieldOf(part, reading);

        if (field !== null) {
            fields.push(field);
        }
    }

    return { body: { type: 'form', fields }, notices: reading.notices, files: reading.files };
}
