import { useMessages } from '@mandor/i18n';
import { KeyIcon } from '@mandor/icons';
import { MenuItem } from '@mandor/ui';

import { requestWorkspaceAuth } from '../../lib/workspace-auth-request.js';

/** The line of the menu of the open workspace for the auth everything below inherits. */
export function WorkspaceAuthItem() {
    const messages = useMessages('auth');

    return (
        <MenuItem onSelect={requestWorkspaceAuth}>
            <KeyIcon />
            {messages('action')}
        </MenuItem>
    );
}
