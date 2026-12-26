import { CornerStack } from '@mandor/ui';
import { useStore } from 'zustand';

import { ExportCard } from '../../../export/components/card/ExportCard.js';
import { ExportWatch } from '../../../export/components/status-line/ExportWatch.js';
import { exportRunStore } from '../../../export/export-run-store.js';
import { QueuePanel } from '../../../queue/components/card/QueuePanel.js';
import { QueueWatch } from '../../../queue/components/status-line/QueueWatch.js';
import type { Reveal } from '../../../queue/hooks/useOpenLanded.js';
import { queueStore } from '../../../queue/queue-store.js';

type ExchangeCardsProps = {
    onReveal: Reveal;
    /** A workspace of its own landed. */
    onWorkspaceLanded: (workspaceId: string) => Promise<void>;
};

/**
 * What the window shows of the imports and the exports under way, mounted once by the app: a card
 * each in the bottom corner, their buttons on the status line and what is said aloud about them.
 */
export function ExchangeCards({ onReveal, onWorkspaceLanded }: ExchangeCardsProps) {
    const importSince = useStore(queueStore, (state) => state.since);
    const exportSince = useStore(exportRunStore, (state) => state.run?.since ?? 0);
    // The last one started stands at the bottom; keyed, so neither is drawn anew as they swap.
    const cards = [<QueuePanel key="import" onReveal={onReveal} />, <ExportCard key="export" />];

    if (importSince > exportSince) {
        cards.reverse();
    }

    return (
        <>
            <QueueWatch onWorkspaceLanded={onWorkspaceLanded} />
            <ExportWatch />
            <CornerStack>{cards}</CornerStack>
        </>
    );
}
