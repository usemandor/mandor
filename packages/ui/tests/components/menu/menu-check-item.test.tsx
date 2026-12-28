import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MenuCheckItem } from '../../../src/components/menu/MenuCheckItem.js';
import { Menu } from '../../../src/components/menu/Menu.js';
import { MenuContent } from '../../../src/components/menu/MenuContent.js';
import { MenuLabel } from '../../../src/components/menu/MenuLabel.js';
import { MenuTrigger } from '../../../src/components/menu/MenuTrigger.js';

afterEach(cleanup);

/** Radix opens a menu on the pointerdown of its trigger. */
function open(): void {
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Open' }), {
        button: 0,
        ctrlKey: false,
    });
}

describe('a menu of things to turn on and off', () => {
    it('says each one with its box, under a name that is not one of them', () => {
        const onSelect = vi.fn();

        render(
            <Menu>
                <MenuTrigger>
                    <button type="button">Open</button>
                </MenuTrigger>
                <MenuContent>
                    <MenuLabel>Columns</MenuLabel>
                    <MenuCheckItem checked onSelect={() => undefined}>
                        Value
                    </MenuCheckItem>
                    <MenuCheckItem checked={false} onSelect={onSelect}>
                        Type
                    </MenuCheckItem>
                </MenuContent>
            </Menu>,
        );
        open();

        const boxes = screen.getAllByRole('menuitemcheckbox');

        expect(screen.getByRole('menu')).toHaveTextContent('Columns');
        expect(boxes.map((box) => box.getAttribute('aria-checked'))).toEqual(['true', 'false']);

        fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Type' }));

        expect(onSelect).toHaveBeenCalledOnce();
    });
});
