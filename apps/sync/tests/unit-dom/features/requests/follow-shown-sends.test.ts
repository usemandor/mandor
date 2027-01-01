import { itemResource } from '@mandor/collections';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    followShownSends,
    shownRuns,
} from '../../../../src/renderer/features/requests/lib/follow-shown-sends.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';

const RESOURCE = itemResource('Local', 'local', 'eventos');
const SEND_ID = '6f0c2f8e-7a3b-4c52-9a38-0d3f8b8c3e11';
const SENDING = { [RESOURCE]: { sendId: SEND_ID, state: 'sending' } } as const;

afterEach(() => {
    requestsStore.setState({ sends: {} });
});

describe('the sends some resource shows', () => {
    it('are told whenever they may have changed, until stopped along with the hearing', () => {
        const told: string[][] = [];
        const stopHearing = vi.fn();
        const stop = followShownSends(stopHearing, (sendIds) => {
            told.push([...sendIds]);
        });

        requestsStore.setState({ sends: SENDING });
        requestsStore.setState({ sends: {} });
        stop();
        requestsStore.setState({ sends: SENDING });

        expect(told).toEqual([[SEND_ID], []]);
        expect(stopHearing).toHaveBeenCalledOnce();
    });
});

describe('what is kept of each send', () => {
    it('lets go of the ones no resource shows and keeps the record when none goes', () => {
        const runs = { one: 1, other: 2 };

        expect(shownRuns(runs, new Set(['one']))).toEqual({ one: 1 });
        expect(shownRuns(runs, new Set(['one', 'other']))).toBe(runs);
    });
});
