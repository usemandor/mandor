import { type HttpSend, scanTemplate } from '@mandor/schema';

/** The body kinds whose sender writes the content type itself, with the boundary of that send. */
const OWN_TYPE = new Set(['urlencoded', 'form']);

/**
 * The content type the request sends its body under: the one of its `Content-Type` header,
 * switched on, else the one of the kind of its body. A header that waits for a variable says
 * nothing yet, and a boundary belongs to one send.
 */
export function sentContentType(request: HttpSend, ofBody: string): string {
    const header = request.headers.find(
        ({ key, enabled }) => enabled && key.toLowerCase() === 'content-type',
    );
    const written = header?.value.trim() ?? '';

    if (OWN_TYPE.has(request.body.type) || written === '' || hasVariables(written)) {
        return ofBody;
    }

    return written
        .split(';')
        .filter((part) => !/^\s*boundary\s*=/iu.test(part))
        .join(';');
}

function hasVariables(text: string): boolean {
    return scanTemplate(text).some(({ kind }) => kind === 'variable');
}
