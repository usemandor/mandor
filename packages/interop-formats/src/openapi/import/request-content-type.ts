import type { InteropRequestBody } from '@mandor/interop-core';
import type { RequestLine, SendableBody } from '@mandor/schema';

/** The content type the export writes for a text body that names none of its own. */
const DEFAULT_TYPES = new Map<SendableBody['type'], string>([
    ['json', 'application/json'],
    ['xml', 'application/xml'],
    ['text', 'text/plain'],
]);

/**
 * The header rows of a request with the content type of its body said once: a media type its
 * kind does not already say becomes its `Content-Type`, and the parameter of that name a
 * document declares, which OpenAPI asks to ignore, leaves.
 */
export function headersOfRequest(
    rows: readonly RequestLine[],
    body: SendableBody,
    documented: InteropRequestBody | undefined,
): RequestLine[] {
    const others = rows.filter(({ key }) => key.toLowerCase() !== 'content-type');
    const ofKind = DEFAULT_TYPES.get(body.type);
    const type = documented?.contentType;

    if (ofKind === undefined || type === undefined || type === ofKind || type.includes('*')) {
        return others;
    }

    return [...others, { key: 'Content-Type', value: type, enabled: true }];
}
