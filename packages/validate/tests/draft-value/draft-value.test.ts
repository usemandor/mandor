import { describe, expect, it } from 'vitest';

import { draftValue } from '../../src/draft-value/draft-value.js';

describe('the value a payload holds as it is written (draftValue)', () => {
    it('is the one of plain JSON', () => {
        expect(draftValue('{ "id": 1, "tags": ["a"] }')).toEqual({ value: { id: 1, tags: ['a'] } });
        expect(draftValue('null')).toEqual({ value: null });
    });

    it('passes over comments and trailing commas, as the send does', () => {
        const text = '{\n  // the order\n  "id": 1, /* "old": 2, */\n  "tags": ["a",],\n}';

        expect(draftValue(text)).toEqual({ value: { id: 1, tags: ['a'] } });
    });

    it('knows nothing of a template written bare, and keeps one written in a text', () => {
        const text = '{ "id": {{orderId}}, "list": [{{a}}, 2], "name": "Order {{orderId}}" }';

        expect(draftValue(text)).toEqual({
            value: { id: Infinity, list: [Infinity, 2], name: 'Order {{orderId}}' },
        });
    });

    /** The mask is digits: a key that kept it would name a member nobody wrote. */
    it('keeps the name of a key a template writes', () => {
        expect(draftValue('{ "{{field}}": 1, }')).toEqual({ value: { '{{field}}': 1 } });
    });

    it('is a value of its own when the whole payload is a template', () => {
        expect(draftValue('{{body}}')).toEqual({ value: Infinity });
    });

    it('is nothing while the text does not read', () => {
        expect(draftValue('')).toBeNull();
        expect(draftValue('{ "id": ')).toBeNull();
        expect(draftValue('{ {{field}}: 1 }')).toBeNull();
        expect(draftValue('<html><body>{{title}}</body></html>')).toBeNull();
    });
});
