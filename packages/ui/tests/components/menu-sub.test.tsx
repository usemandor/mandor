// A line of a menu that opens more lines, and the field that narrows a long list of them.
// Reaches `MenuSub`, `MenuSubTrigger`, `MenuSubContent`, `MenuFilter` and `menu-filter-keys`.

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import {
    Button,
    Menu,
    MenuContent,
    MenuFilter,
    MenuItem,
    MenuSub,
    MenuSubContent,
    MenuSubTrigger,
    MenuTrigger,
} from '../../src/index.js';

const NAMES = ['Denied', 'Gone'];

function Lines() {
    const [typed, setTyped] = useState('');

    return (
        <>
            <MenuFilter label="Filter" onValueChange={setTyped} value={typed} />
            {NAMES.filter((name) => name.includes(typed)).map((name) => (
                <MenuItem key={name} onSelect={() => undefined}>
                    {name}
                </MenuItem>
            ))}
        </>
    );
}

async function openLines(): Promise<HTMLElement> {
    render(
        <Menu>
            <MenuTrigger>
                <Button>Options</Button>
            </MenuTrigger>
            <MenuContent>
                <MenuSub>
                    <MenuSubTrigger>New example</MenuSubTrigger>
                    <MenuSubContent>
                        <Lines />
                    </MenuSubContent>
                </MenuSub>
            </MenuContent>
        </Menu>,
    );
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Options' }), {
        button: 0,
        ctrlKey: false,
    });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'New example' }));

    return screen.findByRole('searchbox', { name: 'Filter' });
}

describe('a line of a menu that opens more lines', () => {
    it('says that it opens them and shows them when pressed', async () => {
        await openLines();

        expect(screen.getByRole('menuitem', { name: 'New example' })).toHaveAttribute(
            'aria-expanded',
            'true',
        );
        expect(screen.getByRole('menuitem', { name: 'Gone' })).toBeVisible();
    });

    it('takes the focus to its filter, which keeps what is typed', async () => {
        const field = await openLines();

        await waitFor(() => {
            expect(field).toHaveFocus();
        });
        fireEvent.keyDown(field, { key: 'G' });

        expect(field).toHaveFocus();
    });

    it('leaves the field for the first line with the arrow down', async () => {
        const field = await openLines();

        field.textContent = 'Go';
        fireEvent.input(field);
        fireEvent.keyDown(field, { key: 'ArrowDown' });

        expect(screen.getByRole('menuitem', { name: 'Gone' })).toHaveFocus();
        expect(screen.queryByRole('menuitem', { name: 'Denied' })).toBeNull();
    });

    it('closes with Escape from the field', async () => {
        const field = await openLines();

        fireEvent.keyDown(field, { key: 'Escape' });

        await waitFor(() => {
            expect(screen.queryByRole('searchbox', { name: 'Filter' })).toBeNull();
        });
    });
});
