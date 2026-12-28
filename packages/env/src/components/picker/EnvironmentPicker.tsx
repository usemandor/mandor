import { AddIcon, NoneIcon, SettingsIcon } from '@mandor/icons';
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
import { addEnvironment } from '../../lib/pending-environment-write.js';
import { openManagedEnvironments } from '../../managed-environments.js';
import { EnvironmentChoices } from './EnvironmentChoices.js';

/**
 * The environment of the window, beside the settings in the title bar of both apps: it names the
 * one in force, offers the others and opens the dialog that manages them. The default of the
 * workspace is one line like any other, checked while it rules; without a default, a line takes
 * the choice away. With none in force it is only its icon.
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

    function choose(environmentId: string | null): void {
        const workspaceId = shellStore.getState().activeWorkspaceId;

        if (workspaceId !== null) {
            fireAndForget(envStore.getState().setActive(workspaceId, environmentId));
        }
    }

    /** Picking the default follows it, so the window moves with it when the workspace changes it. */
    function pick(environmentId: string): void {
        choose(environmentId === fallback?.id ? null : environmentId);
    }

    function create(): void {
        const workspaceId = shellStore.getState().activeWorkspaceId;

        if (workspaceId === null) {
            return;
        }

        // The new one opens at once in the dialog that manages them, empty as it is.
        openManagedEnvironments(workspaceId, addEnvironment(workspaceId, messages('defaultName')));
    }

    function manage(): void {
        const workspaceId = shellStore.getState().activeWorkspaceId;

        if (workspaceId !== null) {
            openManagedEnvironments(workspaceId, ruling?.id ?? null);
        }
    }

    // With no workspace there is nothing to choose: the icon alone, and no menu behind it.
    if (workspaceId === null) {
        return <IconButton disabled icon="environment" label={messages('triggerNone')} />;
    }

    return (
        <Menu checkable>
            <EnvironmentTrigger label={ruling?.name} />
            <MenuContent>
                <NoneLine
                    checked={ruling === undefined}
                    offered={fallback === undefined}
                    onClear={() => {
                        choose(null);
                    }}
                />
                <EnvironmentChoices onChange={pick} options={options} value={ruling?.id ?? null} />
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
    /** What rules, as it reads; none leaves only the icon. */
    label: string | undefined;
};

function EnvironmentTrigger({ label }: EnvironmentTriggerProps) {
    const messages = useMessages('environment');

    if (label === undefined) {
        return (
            <MenuTrigger>
                <IconButton icon="environment" label={messages('triggerNone')} />
            </MenuTrigger>
        );
    }

    return <MenuButton icon="environment" label={label} variant="ghost" />;
}

type NoneLineProps = {
    checked: boolean;
    /** Not where the workspace has a default: with nothing chosen, that one rules. */
    offered: boolean;
    onClear: () => void;
};

/** The line that leaves the window with no environment. */
function NoneLine({ checked, offered, onClear }: NoneLineProps) {
    const messages = useMessages('environment');

    if (!offered) {
        return null;
    }

    return (
        <MenuItem checked={checked} onSelect={onClear}>
            <NoneIcon />
            {messages('none')}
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
