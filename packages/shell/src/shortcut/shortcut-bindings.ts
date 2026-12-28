import type { KeybindingsMap } from 'tinykeys';

import { availableCommands } from '../command/command-registry.js';
import { shellStore } from '../shell-store.js';
import type { Shortcut } from './default-shortcuts.js';

/**
 * The one place a combination turns into work.
 *
 * A shortcut whose command is not registered, or whose condition does not hold, does nothing and
 * lets the key through: the same answer the palette gives by leaving the command off its list.
 */
function fire(shortcut: Shortcut, event: KeyboardEvent): void {
    const state = shellStore.getState();
    const found = availableCommands(state).find((each) => each.id === shortcut.command);
    const from = event.target instanceof HTMLElement ? event.target : null;

    if (found === undefined || (shortcut.onTabs === true && inDialog(from))) {
        return;
    }

    event.preventDefault();

    if (shortcut.onTabs === true) {
        from?.blur();
    }

    found.run(state);
}

function inDialog(element: HTMLElement | null): boolean {
    return element !== null && element.closest('[role="dialog"], [role="alertdialog"]') !== null;
}

export function bindingsOf(shortcuts: readonly Shortcut[]): KeybindingsMap {
    return Object.fromEntries(
        shortcuts.map((shortcut) => [
            shortcut.combination,
            (event: KeyboardEvent) => {
                fire(shortcut, event);
            },
        ]),
    );
}
