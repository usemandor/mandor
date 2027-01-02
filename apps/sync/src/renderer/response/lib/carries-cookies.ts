import type { HttpResponse } from '@mandor/schema';

/** A gRPC answer, the one whose status is below a hundred, has metadata and no cookies. */
export function carriesCookies({ status }: Pick<HttpResponse, 'status'>): boolean {
    return status >= 100;
}
