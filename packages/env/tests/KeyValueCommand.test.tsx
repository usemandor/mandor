import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { KeyValueCommand } from '../src/components/key-value/KeyValueCommand.js';
import { mountAlone } from './support/key-value-state.js';

afterEach(cleanup);

describe('a command of the head of a table', () => {
    /** The word it shows may be put away by the width: its name cannot come from it alone. */
    it('is called by its label whatever is written inside, and runs when pressed', () => {
        const onClick = vi.fn();

        mountAlone(
            <KeyValueCommand label="Edición masiva" onClick={onClick}>
                <span>≡</span>
            </KeyValueCommand>,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Edición masiva' }));

        expect(onClick).toHaveBeenCalledOnce();
    });
});
