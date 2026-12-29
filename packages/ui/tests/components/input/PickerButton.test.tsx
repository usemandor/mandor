import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PickerButton } from '../../../src/components/input/PickerButton.js';
import { Popover } from '../../../src/components/popover/Popover.js';
import { PopoverPanel } from '../../../src/components/popover/PopoverPanel.js';
import { PopoverTrigger } from '../../../src/components/popover/PopoverTrigger.js';
import { SettingRow } from '../../../src/components/settings/SettingRow.js';
import { byPart } from '../../../src/testing/by-part.js';

describe('the trigger of a list drawn by its owner', () => {
    it('holds what is chosen and is pressed like any button', () => {
        const onClick = vi.fn();

        render(<PickerButton onClick={onClick}>Dracula</PickerButton>);
        fireEvent.click(screen.getByRole('button', { name: 'Dracula' }));

        expect(onClick).toHaveBeenCalledOnce();
    });

    it('takes the name and the help of the setting it stands in', () => {
        render(
            <SettingRow help="The letter of the window." label="Font">
                <PickerButton>Verdana</PickerButton>
            </SettingRow>,
        );

        expect(screen.getByRole('button', { name: 'Font' })).toHaveAccessibleDescription(
            'The letter of the window.',
        );
    });

    it('opens a list as tall and as wide as its room, and says that it did', () => {
        render(
            <Popover>
                <PopoverTrigger>
                    <PickerButton>Dracula</PickerButton>
                </PopoverTrigger>
                <PopoverPanel label="Themes" shape="choice">
                    list
                </PopoverPanel>
            </Popover>,
        );

        const trigger = screen.getByRole('button', { name: 'Dracula' });

        fireEvent.click(trigger);

        expect(trigger).toHaveAttribute('aria-expanded', 'true');
        expect(byPart('popover-panel')).toHaveAttribute('data-shape', 'choice');
    });
});
