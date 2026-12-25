import { AddIcon, EnvironmentIcon, NoneIcon, SettingsIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import { fireAndForget, shellStore, useShellStore } from '@mandor/shell';
import {
    IconButton,
    Menu,
    MenuButton,
    MenuContent,
    MenuItem,
    MenuSeparator,
    MenuTrigger,
} from '@mandor/ui';
import { useStore } from 'zustand';

import { envStore } from '../../env-store.js';
import { useEnvironments } from '../../hooks/useEnvironments.js';
import { openManagedEnvironments } from '../../managed-environments.js';
import { EnvironmentChoices } from './EnvironmentChoices.js';

/**
 * The environment of the window, beside the settings in the title bar of both apps: it names the
 * one in force, offers the others, takes the choice away and opens the dialog that manages them.
 * With none in force it is only its icon.
 *
 * It is also what brings them in: it stays in the title bar for as long as the window is on a
 * workspace, so whatever reads the environments elsewhere — a connection, its settings, the
 * dialog — finds them read, also right after a restart.
 */
export function EnvironmentPicker() {
    const messages = useMessages('environment');
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const options = useEnvironments();
    const chosenId = useStore(envStore, (state) =>
        workspaceId === null ? undefined : state.activeEnvironmentIds[workspaceId],
    );
    const defaultId = useStore(envStore, (state) =>
        workspaceId === null ? undefined : state.defaultEnvironmentIds[workspaceId],
    );
    const chosen = options.find((environment) => environment.id === chosenId);
    // With none chosen, the default of the workspace rules.
    const fallback = options.find((environment) => environment.id === defaultId);
    const ruling = chosen ?? fallback;
    const defaultNamed = fallback && messages('defaultNamed', { name: fallback.name });

    function choose(environmentId: string | null): void {
        const workspaceId = shellStore.getState().activeWorkspaceId;

        if (workspaceId !== null) {
            fireAndForget(envStore.getState().setActive(workspaceId, environmentId));
        }
    }

    function create(): void {
        const workspaceId = shellStore.getState().activeWorkspaceId;

        if (workspaceId === null) {
            return;
        }

        // The new one opens at once in the dialog that manages them, empty as it is.
        fireAndForget(
            envStore
                .getState()
                .create(workspaceId, messages('defaultName'))
                .then((createdId) => {
                    if (createdId !== null) {
                        openManagedEnvironments(workspaceId, createdId);
                    }
                }),
        );
    }

    function manage(): void {
        const workspaceId = shellStore.getState().activeWorkspaceId;

        if (workspaceId !== null) {
            openManagedEnvironments(workspaceId, ruling?.id ?? null);
        }
    }

    return (
        <Menu checkable>
            <EnvironmentTrigger
                disabled={workspaceId === null}
                label={chosen?.name ?? defaultNamed}
            />
            <MenuContent>
                <ClearChoiceLine
                    checked={chosen === undefined}
                    fallbackName={fallback?.name}
                    onClear={() => {
                        choose(null);
                    }}
                />
                <EnvironmentChoices
                    onChange={choose}
                    options={options}
                    value={chosen?.id ?? null}
                />
                <MenuSeparator />
                <EnvironmentCreate empty={options.length === 0} onCreate={create} />
                <MenuItem onSelect={manage}>
                    <SettingsIcon />
                    {messages('manage')}
                </MenuItem>
            </MenuContent>
        </Menu>
    );
}

type EnvironmentTriggerProps = {
    disabled: boolean;
    /** What rules, as it reads; none leaves only the icon. */
    label: string | undefined;
};

function EnvironmentTrigger({ disabled, label }: EnvironmentTriggerProps) {
    const messages = useMessages('environment');

    if (label === undefined) {
        return (
            <MenuTrigger>
                <IconButton
                    disabled={disabled}
                    icon="environment"
                    label={messages('triggerNone')}
                />
            </MenuTrigger>
        );
    }

    return <MenuButton icon="environment" label={label} variant="ghost" />;
}

type ClearChoiceLineProps = {
    checked: boolean;
    /** The default of the workspace, which stays ruling once nothing is chosen. */
    fallbackName: string | undefined;
    onClear: () => void;
};

/** The line that takes the choice away, saying what that leaves in force. */
function ClearChoiceLine({ checked, fallbackName, onClear }: ClearChoiceLineProps) {
    const messages = useMessages('environment');

    if (fallbackName === undefined) {
        return (
            <MenuItem checked={checked} onSelect={onClear}>
                <NoneIcon />
                {messages('none')}
            </MenuItem>
        );
    }

    return (
        <MenuItem checked={checked} onSelect={onClear}>
            <EnvironmentIcon />
            {messages('defaultChoice', { name: fallbackName })}
        </MenuItem>
    );
}

function EnvironmentCreate({ empty, onCreate }: { empty: boolean; onCreate: () => void }) {
    const messages = useMessages('environment');

    if (!empty) {
        return null;
    }

    return (
        <MenuItem onSelect={onCreate}>
            <AddIcon />
            {messages('create')}
        </MenuItem>
    );
}
