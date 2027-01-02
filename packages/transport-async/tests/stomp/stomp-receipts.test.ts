import { describe, expect, it, vi } from 'vitest';

import type { StompFrame } from '../../src/stomp/stomp-frame.js';
import { LATE_RECEIPTS_KEPT, StompReceipts } from '../../src/stomp/stomp-receipts.js';
import { StompRefusedError } from '../../src/stomp/stomp-refused-error.js';

function receipt(id: string | undefined): StompFrame {
    return {
        command: 'RECEIPT',
        headers: id === undefined ? [] : [['receipt-id', id]],
        body: new Uint8Array(),
    };
}

function asked(receipts: StompReceipts) {
    const waiter = { answered: vi.fn(), refused: vi.fn(), lost: vi.fn() };
    const id = receipts.next();

    receipts.wait(id, waiter);

    return { id, ...waiter };
}

describe('receipts', () => {
    it('sets going what each one waits for, once', () => {
        const receipts = new StompReceipts();
        const first = asked(receipts);
        const second = asked(receipts);

        receipts.answer(receipt(second.id));
        receipts.answer(receipt(second.id));

        expect(first.id).not.toBe(second.id);
        expect(first.answered).not.toHaveBeenCalled();
        expect(second.answered).toHaveBeenCalledTimes(1);
    });

    it('says nothing of one nobody asked for, nor of one forgotten', () => {
        const receipts = new StompReceipts();
        const one = asked(receipts);

        receipts.answer(receipt(undefined));
        receipts.answer(receipt('other'));
        receipts.forget(one.id);
        receipts.answer(receipt(one.id));

        expect(one.answered).not.toHaveBeenCalled();
    });

    it('ends the one an error names and leaves the rest to be lost with the line', () => {
        const receipts = new StompReceipts();
        const named = asked(receipts);
        const other = asked(receipts);
        const error = new StompRefusedError('no', 'no');

        receipts.refuse(named.id, error);
        receipts.lose();
        receipts.lose();

        expect(named.refused).toHaveBeenCalledWith(error);
        expect(named.lost).not.toHaveBeenCalled();
        expect(other.refused).not.toHaveBeenCalled();
        expect(other.lost).toHaveBeenCalledTimes(1);
    });

    it('keeps those still waited for, and only the last of those that ran out', () => {
        vi.useFakeTimers();

        const receipts = new StompReceipts();
        const answered: string[] = [];
        const ask = (patienceMs: number): string => {
            const id = receipts.next();

            receipts.waitWithin(id, { answered: () => answered.push(id) }, patienceMs);

            return id;
        };

        const waited = ask(1_000);
        const [oldest, ...kept] = Array.from({ length: LATE_RECEIPTS_KEPT + 1 }, () => ask(10));

        vi.advanceTimersByTime(10);

        for (const id of [waited, oldest ?? '', ...kept]) {
            receipts.answer(receipt(id));
        }

        expect(answered).toEqual([waited, ...kept]);
        vi.useRealTimers();
    });

    it('leaves no clock running once answered or lost', () => {
        vi.useFakeTimers();

        const receipts = new StompReceipts();
        const answered = vi.fn();
        const first = receipts.next();

        receipts.waitWithin(first, { answered }, 10);
        receipts.waitWithin(receipts.next(), { answered }, 10);
        receipts.answer(receipt(first));
        receipts.lose();

        expect(vi.getTimerCount()).toBe(0);
        vi.useRealTimers();
    });

    it('ends in silence a wait with no handler for how it ended', () => {
        const receipts = new StompReceipts();
        const answered = vi.fn();
        const first = receipts.next();
        const second = receipts.next();

        receipts.wait(first, { answered });
        receipts.wait(second, { answered });
        receipts.refuse(first, new StompRefusedError('no', 'no'));
        receipts.lose();

        expect(answered).not.toHaveBeenCalled();
    });
});
