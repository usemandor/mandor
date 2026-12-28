import type { RequestLine } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import {
    withPathRows,
    type PathRowsAside,
} from '../../../../src/renderer/features/requests/lib/with-path-rows.js';
import { httpItem } from '../../support/http-item.js';

const REQUEST = {
    ...httpItem({ name: 'pet' }),
    pathParams: [{ enabled: true, key: 'petId', required: true, value: '7' }],
};

describe('the path rows a url asks for', () => {
    it('gives a name the path says and no row has an empty row of its own', () => {
        expect(withPathRows(REQUEST, { url: '/:owner/pets/:petId' })).toEqual({
            pathParams: [
                { enabled: true, key: 'petId', required: true, value: '7' },
                { enabled: true, key: 'owner', value: '' },
            ],
            url: '/:owner/pets/:petId',
        });
    });

    it('leaves the changes alone when the url names nothing new, or is not what changed', () => {
        expect(withPathRows(REQUEST, { url: '/pets/:petId' })).toEqual({ url: '/pets/:petId' });
        expect(withPathRows(REQUEST, { name: 'pets' })).toEqual({ name: 'pets' });
    });

    it('counts the rows that change brings along, not the ones the request had', () => {
        expect(withPathRows(REQUEST, { pathParams: [], url: '/pets/:petId' })).toEqual({
            pathParams: [{ enabled: true, key: 'petId', value: '' }],
            url: '/pets/:petId',
        });
    });
});

/** Types a url over another, the way the bar hands each keystroke, and keeps what comes back. */
function typing(rows: readonly RequestLine[], ...urls: string[]): RequestLine[] {
    const aside: PathRowsAside = { current: [] };
    let request = { ...REQUEST, pathParams: [...rows], url: urls[0] ?? '' };

    for (const url of urls.slice(1)) {
        request = { ...request, ...withPathRows(request, { url }, aside) };
    }

    return request.pathParams;
}

const ID = { enabled: true, key: 'id', value: '7', description: 'the order' };

describe('the path rows while the url is rewritten', () => {
    it('keeps the value of a parameter renamed letter by letter', () => {
        expect(typing([ID], '/a/:id', '/a/:i', '/a/:', '/a/:u', '/a/:us', '/a/:userId')).toEqual([
            { ...ID, key: 'userId' },
        ]);
    });

    it('drops the empty row of a name the url no longer says', () => {
        expect(typing([{ ...ID, value: '', description: '' }], '/a/:id', '/a')).toEqual([]);
    });

    it('takes a row with a value out, and gives it back when the name is written again', () => {
        expect(typing([ID], '/a/:id/b', '/a/b')).toEqual([]);
        expect(typing([ID], '/a/:id/b', '/a/b', '/a/b/:id')).toEqual([ID]);
    });

    it('takes braces for text: the name they hold is no longer said', () => {
        expect(typing([ID], '/a/:id', '/a/{id}')).toEqual([]);
    });

    it('keeps the value of a parameter while another is written beside it', () => {
        expect(typing([ID], '/a/:id', '/a/:id,', '/a/:id,:', '/a/:id,:b', '/a/:id.json')).toEqual([
            ID,
        ]);
    });

    it('leaves alone a row the url never named', () => {
        expect(typing([ID], '/a', '/a/b')).toEqual([ID]);
    });

    it('does not hand the value of a gone name to one written somewhere else', () => {
        expect(typing([ID], '/:id/x', '/x', '/x/:other')).toEqual([
            { enabled: true, key: 'other', value: '' },
        ]);
    });
});
