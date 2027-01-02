import { useMessages } from '@mandor/i18n';
import type { ConnectionTransport, Environment, Variable } from '@mandor/schema';
import { EditorRail, EditorRailFrame } from '@mandor/ui';
import type { ComponentType, PropsWithChildren } from 'react';
import { useStore } from 'zustand';

import { PublishProperties } from '../../../../editor/PublishProperties.js';
import { StompHeaders } from '../../../../editor/StompHeaders.js';
import type { ComposerPublish } from '../../../../events/composer-events-store.js';
import { connectionsStore } from '../../connections-store.js';
import { selectMqttVersionFor } from '../../selectors.js';

type SettingsBodyProps = {
    connectionId: string;
    environment: Environment | undefined;
    onChange: (part: ComposerPublish) => void;
    onVariablesChange: (variables: readonly Variable[]) => void;
    publish: ComposerPublish | undefined;
};

/** What the message of each broker carries beside its payload. */
const BODIES: Partial<Record<ConnectionTransport, ComponentType<SettingsBodyProps>>> = {
    mqtt: MqttBody,
    stomp: StompBody,
};

type ConnectionPublishSettingsProps = PropsWithChildren<
    SettingsBodyProps & { transport: ConnectionTransport }
>;

/**
 * The settings of the message being composed, beside the rail every section leads with, so the
 * send does not go away with the section.
 */
export function ConnectionPublishSettings({
    children,
    transport,
    ...body
}: ConnectionPublishSettingsProps) {
    const words = useMessages('editor');
    const Body = BODIES[transport] ?? NoBody;

    return (
        <EditorRailFrame>
            <div className="min-h-0 min-w-0 flex-1" data-part="connection-publish-settings">
                <Body {...body} />
            </div>
            <EditorRail label={words('rail')}>{children}</EditorRail>
        </EditorRailFrame>
    );
}

function NoBody() {
    return null;
}

function MqttBody({
    connectionId,
    environment,
    onChange,
    onVariablesChange,
    publish,
}: SettingsBodyProps) {
    const version = useStore(connectionsStore, selectMqttVersionFor(connectionId));

    return (
        <PublishProperties
            environment={environment}
            kept={version === '3.1.1'}
            onChange={(properties) => {
                onChange({ properties });
            }}
            onVariablesChange={onVariablesChange}
            properties={publish?.properties}
        />
    );
}

function StompBody({ environment, onChange, onVariablesChange, publish }: SettingsBodyProps) {
    return (
        <StompHeaders
            environment={environment}
            headers={publish?.headers}
            onChange={(headers) => {
                onChange({ headers });
            }}
            onVariablesChange={onVariablesChange}
        />
    );
}
