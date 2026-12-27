import { describe, expect, it } from 'vitest';

import { warnUnsaved } from '../../../src/tool/unsaved-warning.js';
import { testIo } from '../support/test-io.js';

describe('the warning of a write that stayed out of the history', () => {
    it('says why on stderr', () => {
        const { io, err } = testIo([]);

        warnUnsaved(io, { committed: false, commitError: 'index.lock exists' });

        expect(err.text()).toBe(
            'warning: written to disk but not saved to the history: index.lock exists\n',
        );
    });

    it.each([[{ committed: true }], [null], ['text']])('says nothing of %j', (value) => {
        const { io, err } = testIo([]);

        warnUnsaved(io, value);

        expect(err.text()).toBe('');
    });
});
