import type { SettingsEditing } from '@mandor/ui';

import type { WebsocketDefaults } from '@mandor/schema';
import { MessageSizeRow } from './MessageSizeRow.js';
import { VerifyCertificateRow } from './VerifyCertificateRow.js';

type WebsocketLimitRowsProps = {
    editing: SettingsEditing<WebsocketDefaults>;
    /** The encrypted schemes these limits are read on. */
    scheme?: string;
};

/** How big a frame a websocket takes before it hangs up, and whether it checks who answers. */
export function WebsocketLimitRows({ editing, scheme = 'wss' }: WebsocketLimitRowsProps) {
    return (
        <>
            <MessageSizeRow editing={editing} />
            <VerifyCertificateRow editing={editing} scheme={scheme} />
        </>
    );
}
