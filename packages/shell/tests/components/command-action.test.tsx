import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { CommandAction, registerCommand, shellStore } from '../../src/index.js';

describe('a command offered from an empty region (CommandAction)', () => {
    it('runs the command that arrived after it was drawn, and shows its keys', () => {
        const run = vi.fn();

        render(
            <CommandAction command="shell.commandPalette" icon="search">
                Search commands
            </CommandAction>,
        );

        const action = screen.getByRole('button', { name: 'Search commands' });

        fireEvent.click(action);
        onTestFinished(
            registerCommand({
                category: 'commands:categoryWindow',
                icon: 'search',
                id: 'shell.commandPalette',
                run,
                title: 'commands:commandPalette',
            }),
        );
        fireEvent.click(action);

        expect(run).toHaveBeenCalledExactlyOnceWith(shellStore.getState());
        expect(action).toHaveTextContent('CtrlShiftP');
    });
});
