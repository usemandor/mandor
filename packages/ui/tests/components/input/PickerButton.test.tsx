import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PickerButton } from '../../../src/components/input/PickerButton.js';
import { Popover } from '../../../src/components/popover/Popover.js';
import { PopoverPanel } from '../../../src/components/popover/PopoverPanel.js';
import { PopoverTrigger } from '../../../src/components/popover/PopoverTrigger.js';
import { byPart } from '../../../src/testing/by-part.js';

describe('the trigger of a list drawn by its owner', () => {
    it('holds what is chosen and is pressed like any button', () => {
        const onClick = vi.fn();

        render(<PickerButton onClick={onClick}>Dracula</PickerButton>);
        fireEvent.click(screen.getByRole('button', { name: 'Dracula' }));

        expect(onClick).toHaveBeenCalledOnce();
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
