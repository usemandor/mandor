import { beforeAll, describe, expect, it } from 'vitest';

import {
    brunoFormat,
    insomniaFormat,
    insomniaStreamsFormat,
    postmanFormat,
} from '../../src/index.js';
import { BRUNO_ASYNC_LOSSES, BRUNO_SYNC_LOSSES } from './losses/bruno-losses.js';
import { INSOMNIA_ASYNC_LOSSES, INSOMNIA_SYNC_LOSSES } from './losses/insomnia-losses.js';
import { POSTMAN_LOSSES } from './losses/postman-losses.js';
import { LEDGER_CHECKS, ledgerFindingsOf } from './support/ledger-checks.js';
import type { LedgerCase, LedgerFindings } from './support/ledger.js';

/** Each client format in each app that lists it in its `main/formats.ts`, with what it declares to lose there. */
const CASES: LedgerCase[] = [
    { format: postmanFormat, app: 'sync', rows: POSTMAN_LOSSES },
    { format: insomniaFormat, app: 'sync', rows: INSOMNIA_SYNC_LOSSES },
    { format: insomniaStreamsFormat, app: 'async', rows: INSOMNIA_ASYNC_LOSSES },
    { format: brunoFormat, app: 'sync', rows: BRUNO_SYNC_LOSSES },
    { format: brunoFormat, app: 'async', rows: BRUNO_ASYNC_LOSSES },
];

describe.each(CASES)('what $format.label loses in $app, against what it declares', (held) => {
    let findings: LedgerFindings;

    beforeAll(async () => {
        findings = await ledgerFindingsOf(held);
    });

    it.each(LEDGER_CHECKS)('$asks', ({ gap }) => {
        expect(findings[gap]).toEqual([]);
    });
});
