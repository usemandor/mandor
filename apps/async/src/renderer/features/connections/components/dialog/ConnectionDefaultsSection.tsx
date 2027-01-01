import { useMessages } from '@mandor/i18n';
import { defaultsEditing, SettingsGroup, type SettingsEditing } from '@mandor/ui';
import { useStore } from 'zustand';

import { connectionDefaultsStore } from '../../connection-defaults-store.js';
import type { ConnectionDefaults } from '@mandor/schema';
import { AckTimeoutRow } from './AckTimeoutRow.js';
import { EncodeUrlRow } from './EncodeUrlRow.js';
import { HandshakeTimeoutRow } from './HandshakeTimeoutRow.js';
import { KeepaliveRows } from './KeepaliveRows.js';
import { MessageSizeRow } from './MessageSizeRow.js';
import { RetryRows } from './RetryRows.js';
import { VerifyCertificateRow } from './VerifyCertificateRow.js';
import { WebsocketLimitRows } from './WebsocketLimitRows.js';

/**
 * The defaults of the connections, in the settings of the app: the rows a connection draws,
 * with nothing above them to inherit from. A change reaches every connection that left the row
 * alone, the next time it dials.
 */
export function ConnectionDefaultsSection() {
    const messages = useMessages('connections');
    const defaults = useStore(connectionDefaultsStore, (state) => state.defaults);
    const setDefaults = useStore(connectionDefaultsStore, (state) => state.setDefaults);

    function groupEditing<Group extends keyof ConnectionDefaults>(
        group: Group,
    ): SettingsEditing<ConnectionDefaults[Group]> {
        return defaultsEditing(defaults[group], (values) => {
            setDefaults({ ...defaults, [group]: values });
        });
    }

    return (
        <div
            className="flex min-h-0 min-w-0 flex-col gap-gap-section"
            data-part="connection-defaults"
        >
            <p className="px-pad-control text-xs text-text-secondary">{messages('defaultsHelp')}</p>
            <SettingsGroup title={messages('sectionHandshake')}>
                <HandshakeTimeoutRow editing={groupEditing('handshake')} />
                <EncodeUrlRow editing={groupEditing('handshake')} />
            </SettingsGroup>
            <SettingsGroup title={messages('sectionRetry')}>
                <RetryRows editing={groupEditing('retry')} />
            </SettingsGroup>
            <SettingsGroup title={messages('sectionKeepalive')}>
                <KeepaliveRows editing={groupEditing('keepalive')} />
            </SettingsGroup>
            {/* An event stream that says nothing of its own takes these two as well. */}
            <SettingsGroup
                title={`${messages('transportWebsocket')} · ${messages('transportSse')}`}
            >
                <WebsocketLimitRows editing={groupEditing('websocket')} scheme="wss / https" />
            </SettingsGroup>
            <SettingsGroup title={messages('transportSocketio')}>
                <AckTimeoutRow editing={groupEditing('socketio')} />
                <MessageSizeRow editing={groupEditing('socketio')} />
                <VerifyCertificateRow editing={groupEditing('socketio')} scheme="https" />
            </SettingsGroup>
        </div>
    );
}
