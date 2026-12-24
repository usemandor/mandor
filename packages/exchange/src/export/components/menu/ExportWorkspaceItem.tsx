import { ExportIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import { MenuItem } from '@mandor/ui';

import { requestExport } from '../../lib/export-request.js';

/** The line of the menu of the open workspace that takes it out: it rings, and the dialog opens. */
export function ExportWorkspaceItem() {
    const messages = useMessages('export');

    return (
        <MenuItem
            onSelect={() => {
                requestExport({ scope: 'workspace' });
            }}
        >
            <ExportIcon />
            {messages('export')}
        </MenuItem>
    );
}
