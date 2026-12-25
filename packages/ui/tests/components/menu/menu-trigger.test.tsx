import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Menu } from '../../../src/components/menu/Menu.js';
import { MenuContent } from '../../../src/components/menu/MenuContent.js';
import { MenuItem } from '../../../src/components/menu/MenuItem.js';
import { MenuTrigger } from '../../../src/components/menu/MenuTrigger.js';
import { TooltipProvider } from '../../../src/components/tooltip/TooltipProvider.js';

function draw(tooltip?: string): HTMLElement {
    render(
        <TooltipProvider delayDuration={0}>
            <Menu>
                <MenuTrigger tooltip={tooltip}>
                    <button type="button">Abrir</button>
                </MenuTrigger>
                <MenuContent>
                    <MenuItem onSelect={() => undefined}>Recargar</MenuItem>
                </MenuContent>
            </Menu>
        </TooltipProvider>,
    );

    return screen.getByRole('button', { name: 'Abrir' });
}

describe('the control a menu hangs from', () => {
    it('says its tooltip to whoever reaches it and still opens the menu', async () => {
        const control = draw('Tipo de conexión: WebSocket');

        act(() => {
            control.focus();
        });

        await expect(screen.findByRole('tooltip')).resolves.toHaveTextContent(
            'Tipo de conexión: WebSocket',
        );

        fireEvent.pointerDown(control, { button: 0, ctrlKey: false });

        await expect(screen.findByRole('menuitem', { name: 'Recargar' })).resolves.toBeVisible();
    });

    it('says nothing of its own without one', () => {
        const control = draw();

        act(() => {
            control.focus();
        });

        expect(control).toHaveFocus();
        expect(screen.queryByRole('tooltip')).toBeNull();
    });
});
