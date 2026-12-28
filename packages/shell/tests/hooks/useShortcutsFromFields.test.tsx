import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { registerCommand, shellStore, useShortcuts } from '../../src/index.js';

/** What is asked of the tabs while writing, as in an editor or a browser. */
const TAB_KEYS = [
    { command: 'tab.close', keys: { code: 'KeyW', key: 'w' } },
    { command: 'tab.reopen', keys: { code: 'KeyT', key: 't', shiftKey: true } },
    { command: 'tab.search', keys: { code: 'KeyA', key: 'a', shiftKey: true } },
    { command: 'group.close', keys: { code: 'KeyW', key: 'w', shiftKey: true } },
    { command: 'group.focus.2', keys: { code: 'Digit2', key: '2' } },
];

const UNREGISTER: (() => void)[] = [];
const RAN: string[] = [];

function left(): void {
    RAN.push('left');
}

function Harness() {
    useShortcuts();

    return (
        <>
            <input aria-label="URL" onBlur={left} />
            <div aria-label="Save in" role="dialog">
                <input aria-label="Name" />
            </div>
        </>
    );
}

function pressIn(name: string, keys: object): void {
    const field = screen.getByRole('textbox', { name });

    field.focus();
    fireEvent.keyDown(field, { ctrlKey: true, ...keys });
}

beforeEach(() => {
    shellStore.getState().reset();
    RAN.length = 0;

    for (const { command } of TAB_KEYS) {
        UNREGISTER.push(
            registerCommand({
                category: 'commands:categoryTab',
                icon: 'doc',
                id: command,
                run: () => {
                    RAN.push(command);
                },
                title: 'commands:closeTab',
            }),
        );
    }
});

afterEach(() => {
    cleanup();

    for (const unregister of UNREGISTER.splice(0)) {
        unregister();
    }
});

describe('the keys of the tabs, pressed while writing', () => {
    it.each(TAB_KEYS)('runs $command from a field, which is left first', ({ command, keys }) => {
        render(<Harness />);
        pressIn('URL', keys);

        // What a field holds until it is left is handed over before its tab goes.
        expect(RAN).toEqual(['left', command]);
    });

    it.each(TAB_KEYS)('keeps $command from a dialog, in front of what it acts on', ({ keys }) => {
        render(<Harness />);
        pressIn('Name', keys);

        expect(RAN).toEqual([]);
    });
});
