import { EmptyAction, type IconName } from '@mandor/ui';
import { useMemo, type PropsWithChildren } from 'react';

import { availableCommands } from '../../command/command-registry.js';
import { shellStore } from '../../shell-store.js';
import { isApplePlatform } from '../../shortcut/apple-platform.js';
import { DEFAULT_SHORTCUTS } from '../../shortcut/default-shortcuts.js';
import { shortcutLabel } from '../../shortcut/shortcut-label.js';
import { shortcutTable } from '../../shortcut/shortcut-table.js';

type CommandActionProps = PropsWithChildren<{ command: string; icon: IconName }>;

/**
 * A command of the window offered from an empty region, with the keys that run it when it has
 * any. The command is looked up when it is pressed: the feature that registers it may arrive
 * after the region was drawn, and one that does not apply does nothing.
 */
export function CommandAction({ children, command, icon }: CommandActionProps) {
    const combination = useMemo(
        () => shortcutTable(DEFAULT_SHORTCUTS).get(command)?.combination,
        [command],
    );

    return (
        <EmptyAction
            icon={icon}
            onClick={() => {
                const state = shellStore.getState();

                availableCommands(state)
                    .find(({ id }) => id === command)
                    ?.run(state);
            }}
            shortcut={
                combination === undefined
                    ? undefined
                    : shortcutLabel(combination, isApplePlatform())
            }
        >
            {children}
        </EmptyAction>
    );
}
