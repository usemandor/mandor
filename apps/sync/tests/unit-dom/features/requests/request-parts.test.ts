import { itemResource } from '@mandor/collections';
import { describe, expect, it, vi } from 'vitest';

import {
    keepResponse,
    keepWhenDone,
} from '../../../../src/renderer/features/requests/lib/keep-when-done.js';
import { looseResource } from '../../../../src/renderer/features/requests/lib/loose-resource.js';
import {
    snippetFailure,
    snippetLeftOutAuth,
    snippetLeftOutFile,
} from '../../../../src/renderer/features/requests/lib/snippet-state.js';
import { httpResponseWith } from '../../support/http-response.js';

describe('the parts of a request a view reads', () => {
    it('offers keeping the answer only once the send is done', () => {
        function keep(): void {
            return undefined;
        }

        expect(keepWhenDone({ response: httpResponseWith(), state: 'done' }, keep)).toBe(keep);
        expect(keepWhenDone({ state: 'idle' }, keep)).toBeUndefined();
        expect(keepWhenDone({ sendId: 's1', state: 'sending' }, keep)).toBeUndefined();
    });

    it('hands the answer to the one who keeps it, for a request that has a file', () => {
        const save = vi.fn(() => Promise.resolve());
        const response = httpResponseWith();
        const item = itemResource('Local', 'local', 'crear-pedido');
        const query = [{ enabled: true, key: 'fields', value: 'id' }];
        const keep = keepResponse(item, { query, response, state: 'done' }, save);

        keep?.();

        expect(save).toHaveBeenCalledWith(item, response, query);
        expect(keepResponse(item, { state: 'idle' }, save)).toBeUndefined();
    });

    it('offers keeping what arrived of a cut response, and nothing for a failure with none', () => {
        const save = vi.fn(() => Promise.resolve());
        const response = httpResponseWith({ incomplete: true });
        const item = itemResource('Local', 'local', 'crear-pedido');
        const cut = { error: 'request-closed', response, state: 'failed' } as const;

        keepResponse(item, cut, save)?.();

        expect(save).toHaveBeenCalledWith(item, response, undefined);
        expect(
            keepResponse(item, { error: 'request-closed', state: 'failed' }, save),
        ).toBeUndefined();
    });

    it('does not offer keeping the answer of a request saved nowhere', () => {
        const loose = looseResource('Local', 'local', 'abc');

        expect(
            keepResponse(loose, { response: httpResponseWith(), state: 'done' }, () =>
                Promise.resolve(),
            ),
        ).toBeUndefined();
    });

    it('says why the code could not be written, and what it could not carry', () => {
        expect(snippetFailure({ error: 'bad-request', state: 'failed' })).toBe('bad-request');
        expect(snippetFailure(null)).toBeNull();
        const ready = {
            code: 'curl',
            leftOutAuth: 'digest',
            leftOutFile: 'a.png',
            state: 'ready',
        } as const;

        expect(snippetLeftOutFile(ready)).toBe('a.png');
        expect(snippetLeftOutAuth(ready)).toBe('digest');
        expect(snippetLeftOutFile({ state: 'loading' })).toBeNull();
        expect(snippetLeftOutAuth(null)).toBeNull();
    });
});
