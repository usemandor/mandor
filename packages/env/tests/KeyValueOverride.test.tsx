import { act, cleanup, screen } from '@testing-library/react';
import { ToastProvider } from '@mandor/ui';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { KeyValueOverride } from '../src/components/key-value/KeyValueOverride.js';
import type { KeyValueLine } from '../src/components/key-value/key-value-line.js';
import { envStore } from '../src/env-store.js';
import { mountInTable } from './support/key-value-state.js';

const PLACE = { workspaceId: 'pagos', environmentId: 'prod' };
const LINE: KeyValueLine = { disabled: false, id: '0', name: 'host', value: 'written.test' };

function mount(line: KeyValueLine, scriptPlace: typeof PLACE | undefined = PLACE): void {
    mountInTable(
        <ToastProvider messages={{ close: 'Cerrar', label: 'Notice', region: 'Notices' }}>
            <KeyValueOverride line={line} />
        </ToastProvider>,
        { scriptPlace },
    );
}

function set(name: string, preview: string): void {
    act(() => {
        envStore.getState().showScriptVariables('pagos', 'prod', [{ name, preview }]);
    });
}

function way(): HTMLElement | null {
    return screen.queryByRole('button', { name: 'Quitar el valor que definió un script' });
}

beforeEach(() => {
    envStore.getState().reset();
});

afterEach(cleanup);

describe('the mark of a row whose value a script replaced', () => {
    it('says what goes out instead, with the way back beside it', () => {
        set('host', 'script.test');
        mount(LINE);

        expect(
            screen.getByLabelText(
                'Un script definió otro valor y es el que se envía: «script.test»',
            ),
        ).toHaveTextContent('script');
        expect(way()).toBeInTheDocument();
    });

    it('comes and goes with the value of the script, for the row it names alone', () => {
        mount(LINE);

        expect(way()).toBeNull();

        set('other', '1');

        expect(way()).toBeNull();

        set('host', '');

        expect(way()).toBeInTheDocument();
    });

    it('tells no value over a row marked secret', () => {
        set('host', 'anything');
        mount({ ...LINE, secret: true });

        expect(
            screen.getByLabelText('Un script definió otro valor y es el que se envía'),
        ).toBeVisible();
        expect(screen.queryByLabelText(/anything/)).toBeNull();
    });

    it('says nothing in a table that is not of the variables of an environment', () => {
        set('host', 'script.test');
        mountInTable(<KeyValueOverride line={LINE} />);

        expect(way()).toBeNull();
    });
});
