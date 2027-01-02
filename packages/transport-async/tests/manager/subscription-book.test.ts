import { describe, expect, it } from 'vitest';

import {
    emptySubscriptionBook,
    forgetSubscriptions,
    oweSubscription,
} from '../../src/manager/subscription-book.js';

describe('the subscriptions a connection holds', () => {
    it('owes the next line what nobody could be asked for', () => {
        const book = emptySubscriptionBook();

        oweSubscription(book, { destination: 'a' });

        expect(book.held.get('a')).toMatchObject({ confirmed: false, owed: true });
    });

    it('keeps nothing of a connection that is going away', () => {
        const book = emptySubscriptionBook();

        book.held.set('a', { subscription: { destination: 'a' }, confirmed: true, owed: false });
        book.pending.add({ destination: 'b' });
        book.ended.add('c');
        forgetSubscriptions(book);

        expect(book).toEqual(emptySubscriptionBook());
    });
});
