import type { ConnectionTransport } from '@mandor/schema';
import type { ComponentType } from 'react';

import { PublishProperties } from '../../../../editor/PublishProperties.js';
import { StompHeaders } from '../../../../editor/StompHeaders.js';
import { SHEET_KINDS } from '../../../../sheet/sheet-kinds.js';
import type { useMessageEdit } from '../../hooks/useMessageEdit.js';
import type { HeldMessage } from '../../lib/held-message.js';

type TransportSettingsProps = {
    message: HeldMessage;
    onEdit: ReturnType<typeof useMessageEdit>;
};

/** What a message of each broker carries beside its payload; the other transports nothing. */
export const TRANSPORT_SETTINGS: Partial<
    Record<ConnectionTransport, ComponentType<TransportSettingsProps>>
> = {
    mqtt: MqttSettings,
    stomp: StompSettings,
};

/** The settings of the broker the kind of the message belongs to. */
export function TransportSettings({ message, onEdit }: TransportSettingsProps) {
    const Settings = TRANSPORT_SETTINGS[SHEET_KINDS[message.kind].transport] ?? NoSettings;

    return <Settings message={message} onEdit={onEdit} />;
}

function NoSettings() {
    return null;
}

function MqttSettings({ message, onEdit }: TransportSettingsProps) {
    return (
        <PublishProperties
            onChange={(properties) => {
                onEdit({ properties });
            }}
            properties={message.properties}
        />
    );
}

function StompSettings({ message, onEdit }: TransportSettingsProps) {
    return (
        <StompHeaders
            headers={message.headers}
            onChange={(headers) => {
                onEdit({ headers });
            }}
        />
    );
}
