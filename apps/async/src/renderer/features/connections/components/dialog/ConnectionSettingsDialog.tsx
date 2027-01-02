import { envStore } from '@mandor/env';
import { useMessages } from '@mandor/i18n';
import type { WsState } from '@mandor/ipc';
import type { Connection, Environment, Variable } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';
import { Dialog, DialogBody, DialogNav, DialogNavItem, DialogNavList } from '@mandor/ui';
import { useState, type ComponentType } from 'react';
import { useStore } from 'zustand';

import { connectionsStore } from '../../connections-store.js';
import {
    scheduleConnectionWrite,
    type ConnectionWrite,
} from '../../lib/pending-connection-write.js';
import { settingsSectionsOf, type SettingsSection } from '../../lib/settings-sections.js';
import { selectConnectionStateFor } from '../../selectors.js';
import { useConnectionEnvironmentId } from '../../hooks/useConnectionEnvironmentId.js';
import type { WorkspaceScope } from '../../lib/workspace-scope.js';
import { ConnectionAuthSection } from './ConnectionAuthSection.js';
import { MqttPropertiesSection } from './MqttPropertiesSection.js';
import { MqttWillSection } from './MqttWillSection.js';
import { SettingsAuthSection } from './SettingsAuthSection.js';
import { SettingsConnectionSection } from './SettingsConnectionSection.js';
import { SettingsHeadersSection } from './SettingsHeadersSection.js';
import { SettingsKeepaliveSection } from './SettingsKeepaliveSection.js';
import { SettingsParamsSection } from './SettingsParamsSection.js';
import { SettingsRetrySection } from './SettingsRetrySection.js';
import { SettingsScriptsSection } from './SettingsScriptsSection.js';
import { SettingsSubscriptionsSection } from './SettingsSubscriptionsSection.js';
import { StompHeadersSection } from './StompHeadersSection.js';
import { TransportNote } from './TransportNote.js';

/** What every form of the dialog is handed; each one takes the part of it that it edits. */
type SettingsFormProps = {
    connection: Connection;
    environment: Environment | undefined;
    workspaceId: string;
    onConnectionChange: (changes: ConnectionWrite) => void;
    onVariablesChange: (variables: readonly Variable[]) => void;
};

/** The form each section opens. A new section is one more entry here, and no new branch. */
const FORMS: Record<SettingsSection, ComponentType<SettingsFormProps>> = {
    auth: SettingsAuthSection,
    connectHeaders: StompHeadersSection,
    connection: SettingsConnectionSection,
    connectionAuth: ConnectionAuthSection,
    headers: SettingsHeadersSection,
    keepalive: SettingsKeepaliveSection,
    lastWill: MqttWillSection,
    params: SettingsParamsSection,
    retry: SettingsRetrySection,
    scripts: SettingsScriptsSection,
    subscriptions: SettingsSubscriptionsSection,
    userProperties: MqttPropertiesSection,
};

/** The states of a socket a change made now does not reach: it dialed with what it had. */
const DIALED: ReadonlySet<WsState> = new Set<WsState>(['connecting', 'open', 'reconnecting']);

type AppliesOnNextConnectProps = { connectionId: string; section: SettingsSection };

/**
 * Tells, over the form, that what is changed here waits for the next connect. Nothing is blocked:
 * every field still edits, the connection just keeps the socket it has until it dials again.
 * The subscriptions are the exception: the broker is asked for them as they change.
 */
function AppliesOnNextConnect({ connectionId, section }: AppliesOnNextConnectProps) {
    const messages = useMessages('connections');
    const state = useStore(connectionsStore, selectConnectionStateFor(connectionId));

    if (!DIALED.has(state) || section === 'subscriptions') {
        return null;
    }

    return (
        <p className="py-1 text-xs text-text-secondary" data-part="applies-on-next-connect">
            {messages('appliesOnNextConnect')}
        </p>
    );
}

type ConnectionSettingsDialogProps = {
    closeLabel: string;
    connection: Connection;
    /** The section it opens on; the first one when nobody asked for another. */
    initialSection?: SettingsSection | undefined;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    scope: WorkspaceScope;
};

/**
 * The whole configuration of one connection, in master and detail: the sections on the left,
 * the form of the one being read on the right. Which one is on screen is where the reader
 * stands, not a fact of the connection, so it lives here and closing the dialog forgets it.
 * Every change writes itself through the same pause that edits from the strip travel by, and
 * the variables a header names go to the environment the connection resolves against.
 */
export function ConnectionSettingsDialog({
    closeLabel,
    connection,
    initialSection = 'connection',
    onOpenChange,
    open,
    scope,
}: ConnectionSettingsDialogProps) {
    const messages = useMessages('connections');
    const environments = useStore(envStore, (state) => state.environments);
    const sections = settingsSectionsOf(connection);
    const [chosen, setSection] = useState<SettingsSection>(initialSection);
    // The transport moved under the reader's feet: a section it does not carry reads as the first.
    const section = sections.some((entry) => entry.id === chosen) ? chosen : 'connection';
    const environmentId = useConnectionEnvironmentId(connection);
    const environment = environments.find((entry) => entry.id === environmentId);
    const title = messages(
        sections.find((entry) => entry.id === section)?.labelKey ?? 'settingsTitle',
    );
    const Form = FORMS[section];

    function onConnectionChange(changes: ConnectionWrite): void {
        scheduleConnectionWrite(scope, connection, changes);
    }

    function onVariablesChange(variables: readonly Variable[]): void {
        if (environment !== undefined) {
            fireAndForget(
                envStore.getState().setVariables(scope.workspaceId, environment.id, variables),
            );
        }
    }

    return (
        // modal-policy: short-config-form
        <Dialog closeLabel={closeLabel} onOpenChange={onOpenChange} open={open} title={title}>
            <DialogNav>
                <DialogNavList label={messages('sections')}>
                    {sections.map((entry) => (
                        <DialogNavItem
                            icon={entry.icon}
                            key={entry.id}
                            label={messages(entry.labelKey)}
                            onSelect={() => {
                                setSection(entry.id);
                            }}
                            selected={section === entry.id}
                        />
                    ))}
                </DialogNavList>
            </DialogNav>
            <DialogBody>
                <AppliesOnNextConnect connectionId={connection.id} section={section} />
                <TransportNote section={section} transport={connection.transport} />
                <Form
                    connection={connection}
                    environment={environment}
                    workspaceId={scope.workspaceId}
                    onConnectionChange={onConnectionChange}
                    onVariablesChange={onVariablesChange}
                />
            </DialogBody>
        </Dialog>
    );
}
