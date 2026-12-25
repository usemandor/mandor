import { randomBytes } from 'node:crypto';
import { extname } from 'node:path';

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
export type MultipartPart =
    { name: string; text: string } | { name: string; filename: string; bytes: Uint8Array };

/** A field name as the head of a part holds it: its line breaks as CRLF, then escaped. */
function fieldName(name: string): string {
    return fileName(name.replace(/\r\n|\r|\n/gu, '\r\n'));
}

/** A file name as the head of a part holds it: what would end the quoted string is escaped. */
function fileName(name: string): string {
    return name.replaceAll('\r', '%0D').replaceAll('\n', '%0A').replaceAll('"', '%22');
}

/** The head of a part and what it carries, which goes byte for byte. */
function contentOf(part: MultipartPart): [string, Uint8Array] {
    const disposition = `Content-Disposition: form-data; name="${fieldName(part.name)}"`;

    if ('text' in part) {
        return [disposition, Buffer.from(part.text)];
    }

    const type =
        TYPE_OF_EXTENSION.get(extname(part.filename).toLowerCase()) ?? 'application/octet-stream';

    return [
        `${disposition}; filename="${fileName(part.filename)}"\r\nContent-Type: ${type}`,
        part.bytes,
    ];
}

/**
 * A `multipart/form-data` body, written here and not by `FormData`: that one rewrites the line
 * breaks of a text field and sends every file without a type.
 */
export function multipartOf(parts: readonly MultipartPart[]): {
    bytes: Uint8Array;
    contentType: string;
} {
    const boundary = `----MandorFormBoundary${randomBytes(12).toString('hex')}`;
    const chunks = parts.flatMap((part) => {
        const [head, content] = contentOf(part);

        return [Buffer.from(`--${boundary}\r\n${head}\r\n\r\n`), content, Buffer.from('\r\n')];
    });

    return {
        bytes: new Uint8Array(Buffer.concat([...chunks, Buffer.from(`--${boundary}--\r\n`)])),
        contentType: `multipart/form-data; boundary=${boundary}`,
    };
}
