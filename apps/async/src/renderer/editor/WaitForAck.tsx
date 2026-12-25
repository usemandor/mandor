import { useMessages } from '@mandor/i18n';
import type { ConnectionTransport } from '@mandor/schema';
import { EditorRailButton } from '@mandor/ui';

type WaitForAckProps = {
    enabled: boolean;
    onChange: (enabled: boolean) => void;
    transport: ConnectionTransport;
};

/** Only a transport that names its events has an answer to wait for. */
export function WaitForAck({ enabled, onChange, transport }: WaitForAckProps) {
    const messages = useMessages('connections');

    if (transport !== 'socketio') {
        return null;
    }

    return (
        <EditorRailButton
            active={enabled}
            icon="check-all"
            label={messages('ackSetting')}
            onClick={() => {
                onChange(!enabled);
            }}
        />
    );
}
