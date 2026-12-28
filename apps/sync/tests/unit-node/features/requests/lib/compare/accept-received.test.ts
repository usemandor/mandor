import type { ResponseHeader } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { acceptedExample } from '../../../../../../src/renderer/features/requests/lib/compare/accept-received.js';
import {
    httpResponseWith,
    STORED_BODY,
    textBody,
} from '../../../../../unit-dom/support/http-response.js';

const EXAMPLE = {
    body: '{"id":1}',
    contentType: 'application/json',
    name: 'Creado',
    request: { description: 'with a body' },
    status: '201',
};

describe('the received response taken as the expected one (acceptedExample)', () => {
    it('takes the status, the type and the body of what came', () => {
        const response = httpResponseWith({ body: textBody('{"id":2}'), status: 200 });
        const accepted = acceptedExample(EXAMPLE, response);

        expect(accepted.status).toBe('200');
        expect(accepted.body).toBe('{"id":2}');
    });

    it('keeps the expected body when the received one was not read', () => {
        const response = httpResponseWith({ body: STORED_BODY, status: 200 });
        const accepted = acceptedExample(EXAMPLE, response);

        expect(accepted.body).toBe('{"id":1}');
        expect(accepted.status).toBe('200');
    });

    it('keeps its name and what its request changes', () => {
        const accepted = acceptedExample(EXAMPLE, httpResponseWith({ status: 200 }));

        expect(accepted.name).toBe('Creado');
        expect(accepted.request).toEqual({ description: 'with a body' });
    });

    it('keeps what was said of a header that came again, with its new value', () => {
        const described = {
            ...EXAMPLE,
            headers: [{ name: 'X-Trace', value: '1', description: 'Who.', schema: '{}' }],
        };
        const response = httpResponseWith({ headers: [['x-trace', '2']], status: 200 });

        expect(acceptedExample(described, response).headers).toEqual([
            { name: 'x-trace', value: '2', description: 'Who.', schema: '{}' },
        ]);
    });

    it('takes the headers and the cookies, and drops the ones that no longer came', () => {
        const withHeaders = {
            ...EXAMPLE,
            headers: [{ name: 'x-old', value: '1' }] as ResponseHeader[],
        };
        const accepted = acceptedExample(withHeaders, httpResponseWith({ status: 200 }));

        expect(accepted.headers).toBeUndefined();
        expect(accepted.cookies).toBeUndefined();
    });
});
