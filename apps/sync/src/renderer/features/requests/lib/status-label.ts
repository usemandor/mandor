import { HTTP_STATUS_PHRASES } from '@mandor/schema';

/** A code with its name — `404 Not Found` — and a code nobody named as the code alone. */
export function statusLabelOf(code: string): string {
    const name = HTTP_STATUS_PHRASES[code];

    return name === undefined ? code : `${code} ${name}`;
}
