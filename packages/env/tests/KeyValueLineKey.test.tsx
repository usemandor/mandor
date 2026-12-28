import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { mount } from './support/key-value.js';

afterEach(cleanup);

describe('KeyValueLineKey', () => {
    it('writes the key in a field', () => {
        mount(undefined, { lines: [{ disabled: false, id: '0', name: 'start', value: '1' }] });

        expect(screen.getAllByRole('textbox', { name: 'Clave' })[0]).toHaveTextContent('start');
    });

    it('reads it as text where the table is handed its keys', () => {
        mount(undefined, {
            fixedKeys: true,
            lines: [{ disabled: false, id: '0', name: 'start', value: '1' }],
        });

        expect(screen.getByText('start')).toBeVisible();
        expect(screen.queryByRole('textbox', { name: 'Clave' })).toBeNull();
    });
});
