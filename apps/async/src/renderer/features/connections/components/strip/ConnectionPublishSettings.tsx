import { useMessages } from '@mandor/i18n';
import type { Environment, MqttMessageProperties, Variable } from '@mandor/schema';
import { EditorRail, EditorRailFrame } from '@mandor/ui';
import type { PropsWithChildren } from 'react';
import { useStore } from 'zustand';

import { PublishProperties } from '../../../../editor/PublishProperties.js';
import { connectionsStore } from '../../connections-store.js';
import { selectMqttVersionFor } from '../../selectors.js';

type ConnectionPublishSettingsProps = PropsWithChildren<{
    connectionId: string;
    environment: Environment | undefined;
    onChange: (properties: MqttMessageProperties | undefined) => void;
    onVariablesChange: (variables: readonly Variable[]) => void;
    properties: MqttMessageProperties | undefined;
}>;

/**
 * The settings of the message being composed, beside the rail every section leads with, so the
 * send does not go away with the section.
 */
export function ConnectionPublishSettings({
    children,
    connectionId,
    environment,
    onChange,
    onVariablesChange,
    properties,
}: ConnectionPublishSettingsProps) {
    const words = useMessages('editor');
    const version = useStore(connectionsStore, selectMqttVersionFor(connectionId));

    return (
        <EditorRailFrame>
            <div className="min-h-0 min-w-0 flex-1" data-part="connection-publish-settings">
                <PublishProperties
                    environment={environment}
                    kept={version === '3.1.1'}
                    onChange={onChange}
                    onVariablesChange={onVariablesChange}
                    properties={properties}
                />
            </div>
            <EditorRail label={words('rail')}>{children}</EditorRail>
        </EditorRailFrame>
    );
}
