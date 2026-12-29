import { envStore } from '@mandor/env';
import { useMessages } from '@mandor/i18n';
import { type Connection, namespaceOf, type ResourceUri } from '@mandor/schema';
import { useFailureToast, usePaneDirection, useRecalledSection, useSplit } from '@mandor/shell';
import { Card, SplitHalf, SplitPane, useToast } from '@mandor/ui';
import type { ComponentProps, PropsWithChildren } from 'react';
import { useStore } from 'zustand';

import { FaultActionsContext } from '../../../../activity/fault-actions.js';
import { useComposedSchemaArrival } from '../../hooks/useComposedSchemaArrival.js';
import { useComposerEvent } from '../../hooks/useComposerEvent.js';
import { useComposerSaveShortcut } from '../../hooks/useComposerSaveShortcut.js';
import { useConnectionEditing } from '../../hooks/useConnectionEditing.js';
import { useConnectionPanelState } from '../../hooks/useConnectionPanelState.js';
import { useConnectionRecording } from '../../hooks/useConnectionRecording.js';
import { useWorkspaceScope } from '../../hooks/useWorkspaceScope.js';
import { connectionActions } from '../../lib/connection-actions.js';
import { DEFAULT_CONNECTION_SECTION } from '../../lib/connection-section.js';
import { isLive } from '../../lib/live-state.js';

import type { ConnectionStrip } from '../strip/ConnectionStrip.js';
import { ConnectionActivity } from './ConnectionActivity.js';
import { ConnectionToolbar } from './ConnectionToolbar.js';
import { EventHalf } from './EventHalf.js';
import { RecordButton } from './RecordButton.js';

type ConnectionPanelProps = {
    connectionId: string;
    /** The timeline is filed under the resource, so a tab moved between groups keeps it. */
    resource: ResourceUri;
};

/** Half each until the line is dragged, as in Request: neither side is born the small one. */
const MESSAGE_SHARE = 50;

/** Root of the connections feature: the only component that reads the store. Children get props. */
export function ConnectionPanel({ connectionId, resource }: ConnectionPanelProps) {
    const notifyFailure = useFailureToast();
    const messages = useMessages('connections');
    const toast = useToast();
    const scope = useWorkspaceScope();
    const environments = useStore(envStore, (state) => state.environments);
    const { connection, dialedElsewhere, openedAt, timeline, wsState } = useConnectionPanelState(
        connectionId,
        resource,
    );
    // What is composed goes to its half as the hook hands it out.
    const { composerEvent, ...composed } = useComposerEvent(connectionId);
    const {
        section,
        go: setSection,
        pick,
    } = useRecalledSection(
        { resource, kind: 'connection' },
        (wanted) => wanted ?? DEFAULT_CONNECTION_SECTION,
    );

    useComposedSchemaArrival(composerEvent?.eventResource, setSection);
    const [split, setSplit] = useSplit('connection', MESSAGE_SHARE);
    const live = isLive(wsState);
    const {
        environment,
        onDescriptionChange,
        onEnvironmentChange,
        onTransportChange,
        onUrlChange,
        onVariablesChange,
    } = useConnectionEditing({ connection, environments, scope });
    const { onRecordToggle, recording } = useConnectionRecording({
        connectionId,
        connectionName: connection?.name ?? connectionId,
    });
    const onSaveShortcut = useComposerSaveShortcut({
        connectionId,
        onError: (code) => {
            notifyFailure(code);
        },
    });

    if (connection === undefined) {
        return null;
    }

    // A plain function, so it can wait for the guard: the actions act on a connection that is.
    const { onConnectWithoutScripts, onReconnect, onSend, onToggle } = connectionActions({
        composerEvent,
        connection,
        connectionId,
        eventName: composed.eventName,
        live,
        notify: toast.notify,
        payloadType: composerEvent?.payloadType ?? 'json',
        scope,
        translate: messages,
    });

    return (
        <div
            aria-label={messages('panelLabel')}
            className="flex h-full min-h-0 flex-col gap-gap-gutter"
            data-part="connection-panel"
            onKeyDown={onSaveShortcut}
            role="group"
        >
            <Card aria-label={messages('urlLabel')} size="content">
                <ConnectionToolbar
                    dialedElsewhere={dialedElsewhere}
                    environment={environment}
                    environmentId={connection.environmentId ?? null}
                    environments={environments}
                    onEnvironmentChange={onEnvironmentChange}
                    onReconnect={onReconnect}
                    onToggle={onToggle}
                    onTransportChange={onTransportChange}
                    onUrlChange={onUrlChange}
                    onVariablesChange={onVariablesChange}
                    openedAt={openedAt}
                    transport={connection.transport}
                    url={connection.url}
                    wsState={wsState}
                    namespace={namespaceOf(connection)}
                />
            </Card>
            <FaultActionsContext value={{ connectWithoutScripts: onConnectWithoutScripts }}>
                <ComposerArea
                    {...composed}
                    connection={connection}
                    connectionId={connectionId}
                    description={connection.description ?? ''}
                    environment={environment}
                    event={composerEvent}
                    onDescriptionChange={onDescriptionChange}
                    onSectionChange={pick}
                    onSend={onSend}
                    onSplitChange={setSplit}
                    onVariablesChange={onVariablesChange}
                    resource={resource}
                    section={section}
                    split={split}
                    timeline={timeline}
                    transport={connection.transport}
                >
                    <RecordButton onToggle={onRecordToggle} recording={recording} />
                </ComposerArea>
            </FaultActionsContext>
        </div>
    );
}

type ComposerAreaProps = PropsWithChildren<
    Omit<ComponentProps<typeof ConnectionStrip>, 'payloadType'> & {
        connection: Connection;
        crumbs: readonly string[];
        eventName: string;
        onClose: () => void;
        onEventChange: (event: string) => void;
        onSplitChange: (split: number) => void;
        resource: ResourceUri;
        split: number;
        timeline: ComponentProps<typeof ConnectionActivity>['timeline'];
    }
>;

/**
 * What sits under the card of the connection: the event beside the activity, or over it under the
 * horizontal layout or when the group is too narrow for both, each on a card of its own with the gutter of the frame between
 * them. The activity belongs to the connection, so it stays whether an event is open or not; only
 * the half of the event changes.
 */
function ComposerArea({
    children,
    connection,
    crumbs,
    eventName,
    onClose,
    onEventChange,
    onSplitChange,
    resource,
    split,
    timeline,
    ...strip
}: ComposerAreaProps) {
    const messages = useMessages('connections');
    const direction = usePaneDirection();

    return (
        <SplitPane
            className="min-h-0 flex-1"
            direction={direction}
            gap="gutter"
            initial={MESSAGE_SHARE}
            label={messages('resizeSplit')}
            onValueChange={onSplitChange}
            value={split}
        >
            <SplitHalf>
                <Card aria-label={messages('message')}>
                    <EventHalf
                        connection={connection}
                        crumbs={crumbs}
                        eventName={eventName}
                        onClose={onClose}
                        onEventChange={onEventChange}
                        {...strip}
                    />
                </Card>
            </SplitHalf>
            <SplitHalf>
                <ConnectionActivity
                    connectionId={strip.connectionId}
                    resource={resource}
                    timeline={timeline}
                >
                    {children}
                </ConnectionActivity>
            </SplitHalf>
        </SplitPane>
    );
}
