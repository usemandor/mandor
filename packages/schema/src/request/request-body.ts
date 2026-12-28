import type { LocalFile } from './local-file.js';
import type { RequestLine } from './request-line.js';

/**
 * One row of a `form` body: the usual line, plus whether the value is text or a file of the repo,
 * and the type its part is sent as; with none, a text goes bare and a file by its extension. A
 * file of this machine is in `local`, and its value is empty.
 */
export type RequestFormField = RequestLine & {
    kind: 'text' | 'file';
    contentType?: string | undefined;
    local?: LocalFile | undefined;
};

/**
 * What gets sent, one shape per type. A `json`, `text` or `xml` body keeps its content as
 * written, `{{var}}` included; a `urlencoded` or `form` body is lines; a `binary` body names one
 * file of the repo, relative to its root, or one of this machine in `local`, and none while `file`
 * is empty and there is no `local`. A GraphQL operation is no body of a request of HTTP: it is a
 * kind of request of its own, and only leaves as a body (`SendableBody`).
 */
export type RequestBody =
    | { type: 'none' }
    | { type: 'json' | 'text' | 'xml'; content: string }
    | { type: 'urlencoded'; fields: RequestLine[] }
    | { type: 'form'; fields: RequestFormField[] }
    | { type: 'binary'; file: string; local?: LocalFile | undefined };

/**
 * The body of one type. An intersection, not an `Extract`: `json`, `text` and `xml` share one
 * shape, and extracting one of the three from it would find nothing.
 */
export type RequestBodyOf<T extends RequestBody['type']> = RequestBody & { type: T };
