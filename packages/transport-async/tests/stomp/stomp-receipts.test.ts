import { describe, expect, it, vi } from 'vitest';

import type { StompFrame } from '../../src/stomp/stomp-frame.js';
import { StompReceipts } from '../../src/stomp/stomp-receipts.js';

function receipt(id: string | undefined): StompFrame {
    return {
        command: 'RECEIPT',
        headers: id === undefined ? [] : [['receipt-id', id]],
        body: new Uint8Array(),
    };
}

describe('receipts', () => {
    it('sets going what each one waits for, once', () => {
        const receipts = new StompReceipts();
        const first = vi.fn();
        const second = vi.fn();
        const one = receipts.ask(first);
        const two = receipts.ask(second);

        receipts.answer(receipt(two));
        receipts.answer(receipt(two));

        expect(one).not.toBe(two);
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledTimes(1);
    });

    it('says nothing of one nobody asked for, nor of one forgotten', () => {
        const receipts = new StompReceipts();
        const then = vi.fn();
        const id = receipts.ask(then);

        receipts.answer(receipt(undefined));
        receipts.answer(receipt('other'));
        receipts.clear();
        receipts.answer(receipt(id));

        expect(then).not.toHaveBeenCalled();
    });
});
