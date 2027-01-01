import { describe, expect, it } from 'vitest';

import { emptySubscriptionBook, forgetSubscriptions } from '../../src/manager/subscription-book.js';

describe('the subscriptions a connection holds', () => {
    it('keeps nothing of a connection that is going away', () => {
        const book = emptySubscriptionBook();

        book.held.set('a', { subscription: { destination: 'a' }, confirmed: true, owed: false });
        book.pending.add({ destination: 'b' });
        forgetSubscriptions(book);

        expect(book).toEqual(emptySubscriptionBook());
    });
});
