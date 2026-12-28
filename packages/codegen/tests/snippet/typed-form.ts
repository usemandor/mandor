import type { SnippetRequest } from '../../src/snippet/snippet-request.js';

/** A form whose two fields say what they are: a text and a file. */
export const TYPED_FORM: SnippetRequest = {
    method: 'POST',
    url: 'http://a.test/',
    headers: [],
    body: {
        type: 'form',
        fields: [
            { name: 'data', value: '{}', kind: 'text', contentType: 'application/json' },
            { name: 'pic', value: 'img/me.png', kind: 'file', contentType: 'image/x-me' },
        ],
    },
};
