import { useMessages } from '@mandor/i18n';
import type { MqttOptions } from '@mandor/schema';
import { Input, SettingRow } from '@mandor/ui';
import { useState } from 'react';

import { alpnOf } from '../../lib/alpn-protocols.js';

type MqttAlpnRowProps = {
    alpn: readonly string[] | undefined;
    onWrite: (part: Partial<MqttOptions>) => void;
};

/** The protocols offered in the TLS handshake, written in one line. */
export function MqttAlpnRow({ alpn, onWrite }: MqttAlpnRowProps) {
    const messages = useMessages('connections');
    // The line keeps what was typed: a space waiting for the next name is not a name yet.
    const [typed, setTyped] = useState(() => (alpn ?? []).join(' '));

    return (
        <SettingRow help={messages('alpnHelp')} label={messages('alpn')}>
            <Input
                label={messages('alpn')}
                onValueChange={(text) => {
                    setTyped(text);
                    onWrite({ alpn: alpnOf(text) });
                }}
                value={typed}
            />
        </SettingRow>
    );
}
