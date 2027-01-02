import type { HttpResponse } from '@mandor/schema';

/** Whether HTTP answered: a gRPC answer, its status below a hundred, has metadata, no cookies. */
export function answeredOverHttp({ status }: Pick<HttpResponse, 'status'>): boolean {
    return status >= 100;
}
