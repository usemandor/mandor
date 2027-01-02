import { useMessages } from '@mandor/i18n';

import type { ConnectionStatusEntry } from '../../activity-entry.js';
import { statusLabelOf } from '../../lib/entry-words.js';
import { DockBand } from './DockBand.js';

type ConnectionStatusDetailProps = {
    entry: ConnectionStatusEntry;
};

/**
 * The socket coming up or going down, read in the same dock as any other line. Its moment is the
 * band's to say, as for a frame; the dock says only what happened, and why nothing tries again
 * where its server was who disconnected it.
 */
export function ConnectionStatusDetail({ entry }: ConnectionStatusDetailProps) {
    const messages = useMessages('connections');
    const { byServer } = entry.detail;

    return (
        <>
            <DockBand entry={entry} />
            <div
                className="min-h-0 flex-1 overflow-auto px-pad-panel py-pad-control"
                data-format="text"
                data-part="activity-detail"
            >
                <p className="text-sm text-text-secondary">
                    {messages(
                        byServer === true
                            ? 'stateDisconnectedByServerHelp'
                            : statusLabelOf(entry.detail),
                    )}
                </p>
            </div>
        </>
    );
}
