import { GrpcNumberRow } from '@mandor/grpc-editor';
import { useMessages } from '@mandor/i18n';
import { CONNECTION_MAXIMA, type Connection, type GrpcOptions } from '@mandor/schema';
import { Input, SettingRow, Switch } from '@mandor/ui';

import { useConnectionOverrides } from '../../hooks/useConnectionOverrides.js';
import type { ConnectionWrite } from '../../lib/pending-connection-write.js';
import { MessageSizeRow } from './MessageSizeRow.js';
import { VerifyCertificateRow } from './VerifyCertificateRow.js';

type GrpcSettingsRowsProps = {
    connection: Connection;
    onConnectionChange: (changes: ConnectionWrite) => void;
};

/**
 * The rows a gRPC connection dials with: the authority it calls, what bounds each call and what
 * keeps its channel. What the connection does not decide is not written to its file.
 */
export function GrpcSettingsRows({ connection, onConnectionChange }: GrpcSettingsRowsProps) {
    const labels = useMessages('grpc');
    const words = useMessages('connections');
    const limits = useConnectionOverrides('websocket', connection.grpc ?? {}, (grpc) => {
        onConnectionChange({ grpc });
    });
    const grpc = connection.grpc ?? {};

    function set(part: Partial<GrpcOptions>): void {
        onConnectionChange({ grpc: { ...grpc, ...part } });
    }

    return (
        <>
            <SettingRow help={labels('authorityHelp')} label={labels('authority')} stacked>
                <Input
                    label={labels('authority')}
                    onValueChange={(authority) => {
                        set({ authority: authority === '' ? undefined : authority });
                    }}
                    value={grpc.authority ?? ''}
                />
            </SettingRow>
            <GrpcNumberRow
                help={labels('deadlineHelp')}
                label={labels('deadline')}
                max={CONNECTION_MAXIMA.grpc.deadlineMs}
                min={0}
                onNumber={(deadlineMs) => {
                    set({ deadlineMs: deadlineMs === 0 ? undefined : deadlineMs });
                }}
                unit={words('unitMs')}
                value={grpc.deadlineMs ?? 0}
            />
            <GrpcNumberRow
                help={labels('keepaliveHelp')}
                label={labels('keepalive')}
                max={CONNECTION_MAXIMA.grpc.keepaliveMs}
                min={0}
                onNumber={(keepaliveMs) => {
                    set({ keepaliveMs: keepaliveMs === 0 ? undefined : keepaliveMs });
                }}
                unit={words('unitMs')}
                value={grpc.keepaliveMs ?? 0}
            />
            <SettingRow help={labels('includeDefaultsHelp')} label={labels('includeDefaults')}>
                <Switch
                    checked={grpc.includeDefaults ?? true}
                    label={labels('includeDefaults')}
                    onCheckedChange={(included) => {
                        set({ includeDefaults: included ? undefined : false });
                    }}
                />
            </SettingRow>
            <MessageSizeRow editing={limits} of="call" />
            <VerifyCertificateRow editing={limits} scheme="grpcs" />
        </>
    );
}
