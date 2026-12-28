import { randomBytes } from 'node:crypto';
import { extname } from 'node:path';

import type { SendBody } from '@mandor/transport-sync';

import { joinedBody, spells } from './joined-body.js';

/** What a file of a form goes as, by its extension; any other goes as bare bytes. */
const TYPE_OF_EXTENSION = new Map([
    ['.csv', 'text/csv'],
    ['.gif', 'image/gif'],
    ['.gz', 'application/gzip'],
    ['.htm', 'text/html'],
    ['.html', 'text/html'],
    ['.jpeg', 'image/jpeg'],
    ['.jpg', 'image/jpeg'],
    ['.json', 'application/json'],
    ['.mp3', 'audio/mpeg'],
    ['.mp4', 'video/mp4'],
    ['.pdf', 'application/pdf'],
    ['.png', 'image/png'],
    ['.svg', 'image/svg+xml'],
    ['.txt', 'text/plain'],
    ['.webp', 'image/webp'],
    ['.xml', 'application/xml'],
    ['.zip', 'application/zip'],
]);

/** One part of a form: a field of text, or a file under the name it is sent with. */
export type MultipartPart = { name: string; type?: string | undefined } & (
    { text: string } | { filename: string; bytes: SendBody }
);

/** A field name as the head of a part holds it: its line breaks as CRLF, then escaped. */
function fieldName(name: string): string {
    return fileName(name.replace(/\r\n|\r|\n/gu, '\r\n'));
}

/** A file name as the head of a part holds it: what would end the quoted string is escaped. */
function fileName(name: string): string {
    return name.replaceAll('\r', '%0D').replaceAll('\n', '%0A').replaceAll('"', '%22');
}

/** The type a field names for its part, on one line; none when it names nothing. */
function namedType(type: string | undefined): string | undefined {
    const named = type?.trim() ?? '';

    return named === '' ? undefined : named.replaceAll('\r', '%0D').replaceAll('\n', '%0A');
}

function typeOfFile(filename: string): string {
    return TYPE_OF_EXTENSION.get(extname(filename).toLowerCase()) ?? 'application/octet-stream';
}

function typeLine(type: string | undefined): string {
    return type === undefined ? '' : `\r\nContent-Type: ${type}`;
}

/** The head of a part and what it carries, which goes byte for byte. */
function contentOf(part: MultipartPart): [string, SendBody] {
    const disposition = `Content-Disposition: form-data; name="${fieldName(part.name)}"`;

    const named = namedType(part.type);

    if ('text' in part) {
        return [`${disposition}${typeLine(named)}`, Buffer.from(part.text)];
    }

    const type = typeLine(named ?? typeOfFile(part.filename));

    return [`${disposition}; filename="${fileName(part.filename)}"${type}`, part.bytes];
}

/** What RFC 2046 §5.1.1 takes for a boundary: up to 70 of these, not ending in a space. */
const BOUNDARY = /^[\w'()+,./:=? -]{0,69}[\w'()+,./:=?-]$/u;

const BOUNDARY_PARAMETER = /(;\s*boundary=)(?:"([^"]*)"|([^;]*?))(?=\s*(?:;|$))/iu;

function newBoundary(): string {
    return `----MandorFormBoundary${randomBytes(12).toString('hex')}`;
}

/** Whether a written boundary can delimit these parts: well formed, and in none of them. */
async function holds(
    boundary: string,
    parts: readonly (readonly [string, SendBody])[],
): Promise<boolean> {
    if (!BOUNDARY.test(boundary)) {
        return false;
    }

    const delimiter = Buffer.from(`--${boundary}`);

    for (const [head, content] of parts) {
        if (Buffer.from(head).includes(delimiter) || (await spells(content, delimiter))) {
            return false;
        }
    }

    return true;
}

/** The written type with this boundary: the one it named is replaced, a missing one is added. */
function typeWith(written: string, boundary: string): string {
    if (BOUNDARY_PARAMETER.test(written)) {
        return written.replace(BOUNDARY_PARAMETER, `$1${boundary}`);
    }

    return `${written.replace(/[\s;]+$/u, '')}; boundary=${boundary}`;
}

/**
 * A `multipart/form-data` body, written here and not by `FormData`: that one rewrites the line
 * breaks of a text field and sends every file without a type.
 */
export async function multipartOf(
    parts: readonly MultipartPart[],
    written = 'multipart/form-data',
): Promise<{ bytes: SendBody; contentType: string }> {
    const contents = parts.map(contentOf);
    const named = BOUNDARY_PARAMETER.exec(written);
    const wanted = named?.[2] ?? named?.[3];
    const kept = wanted !== undefined && (await holds(wanted, contents));
    const boundary = kept ? wanted : newBoundary();
    const pieces = contents.flatMap(([head, content]) => [
        Buffer.from(`--${boundary}\r\n${head}\r\n\r\n`),
        content,
        Buffer.from('\r\n'),
    ]);

    return {
        bytes: joinedBody([...pieces, Buffer.from(`--${boundary}--\r\n`)]),
        contentType: kept ? written : typeWith(written, boundary),
    };
}
