import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentType, PropsWithChildren } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Field, FormRow, Input, SettingRow } from '../../../src/index.js';

function InField({ children }: PropsWithChildren) {
    return (
        <Field id="redirect-port" label="Redirect port">
            {children}
        </Field>
    );
}

function InFormRow({ children }: PropsWithChildren) {
    return <FormRow label="Redirect port">{children}</FormRow>;
}

function InSettingRow({ children }: PropsWithChildren) {
    return <SettingRow label="Redirect port">{children}</SettingRow>;
}

const BLOCKS: [string, ComponentType<PropsWithChildren>][] = [
    ['Field', InField],
    ['FormRow', InFormRow],
    ['SettingRow', InSettingRow],
];

afterEach(cleanup);

/** An editable line is no element a label focuses by itself: `FieldLabel` hands it over
 * through `focus-labelled`. */
describe('pressing the name of a text field', () => {
    it.each(BLOCKS)('puts the focus in the field of a %s', (_name, Block) => {
        render(
            <Block>
                <Input label="Redirect port" onValueChange={() => undefined} value="" />
            </Block>,
        );

        fireEvent.click(screen.getByText('Redirect port', { selector: 'label' }));

        expect(screen.getByRole('textbox', { name: 'Redirect port' })).toHaveFocus();
    });
});
