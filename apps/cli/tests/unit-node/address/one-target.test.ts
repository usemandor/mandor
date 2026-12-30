import { createWorkspace } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import type { AddressTarget } from '../../../src/address/address-targets.js';
import { oneTarget } from '../../../src/address/one-target.js';
import { UsageError } from '../../../src/cli/usage-error.js';

const PAYMENTS = createWorkspace({ id: 'payments', name: 'Payments', kind: 'sync' });
const CHAT = createWorkspace({ id: 'chat', name: 'Payments', kind: 'async' });

function target(
    origin: string,
    workspace = PAYMENTS,
    paths: (string | null)[] = ['orders'],
): AddressTarget {
    return {
        found: { repo: { origin, id: origin, root: origin, commits: true }, workspace },
        places: paths.map((path) => ({ path, nodes: [] })),
        warnings: [],
    };
}

describe('the one place an address names', () => {
    it('is the place when it reaches exactly one', () => {
        const only = target('Local');

        expect(oneTarget([only, target('Work', PAYMENTS, [])], 'Payments/Orders')).toEqual({
            found: only.found,
            path: 'orders',
        });
    });

    it('is refused when it reaches nothing', () => {
        expect(() => oneTarget([], 'Payments/Nope')).toThrow(UsageError);
        expect(() => oneTarget([], 'Payments/Nope')).toThrow(
            'Nothing matches "Payments/Nope". Run "mandor ls" to see what there is.',
        );
    });

    it('tells each by the address with its method, to copy, beside its id', () => {
        const named: AddressTarget = {
            ...target('Local'),
            places: [
                { path: 'keys/read', nodes: [], written: 'Payments/Keys/GET /a/:id' },
                { path: 'keys/change', nodes: [], written: 'Payments/Keys/PATCH /a/:id' },
            ],
        };

        expect(() => oneTarget([named], 'Payments/Keys//a/:id')).toThrow(
            '\n  "Payments/Keys/GET /a/:id"  --id payments/keys/read  (Request · Local)' +
                '\n  "Payments/Keys/PATCH /a/:id"  --id payments/keys/change  (Request · Local)',
        );
    });

    /** Two places are never guessed between: each is told with the id that names it alone. */
    it('is refused when it reaches more than one, telling each by its id, app and origin', () => {
        const read = (): unknown =>
            oneTarget([target('Local'), target('Work', CHAT, [null])], 'Payments');

        expect(read).toThrow(UsageError);
        expect(read).toThrow(
            '"Payments" matches 2 places. Name one by its id, with --origin too when two share it:\n' +
                '  --id payments/orders  (Request · Local)\n' +
                '  --id chat  (Realtime · Work)',
        );
    });
});
