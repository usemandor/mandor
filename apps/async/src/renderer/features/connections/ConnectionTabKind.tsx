import { EmptyGroup, TabBody, TabIndicator, TabKind, TabStatus, useTab } from '@mandor/shell';

import { AskedSettingsDialog } from './components/dialog/AskedSettingsDialog.js';
import { ConnectionPanel } from './components/panel/ConnectionPanel.js';
import { NoConnectionOpen } from './components/panel/NoConnectionOpen.js';
import { CONNECTIONS_SECTION_ID } from './components/sidebar/ConnectionsSection.js';
import { TabConflictMark } from './components/tab/TabConflictMark.js';
import { ConnectionStatusDot } from './components/tab/ConnectionStatusDot.js';
import { ConnectionTransportMark } from './components/tab/ConnectionTransportMark.js';
import { connectionTitle, subscribeConnectionTitles } from './connection-tab-kind.js';
import { useConnectionConsole } from './hooks/useConnectionConsole.js';
import { useConnectionPushes } from './hooks/useConnectionPushes.js';
import { useFollowedItems } from './hooks/useFollowedItems.js';
import { useScriptNotes } from './hooks/useScriptNotes.js';
import {
    composedItem,
    composerAsks,
    composerHoldsUnsaved,
    saveComposed,
    subscribeComposedItems,
} from './lib/composed-item.js';
import { connectionHeld } from './lib/connection-held.js';
import { releaseConnection } from './lib/release-connection.js';

/** The tab of a connection is named by the id of the connection it holds. */
function TabConnectionPanel() {
    const { resource, tabId } = useTab();

    return <ConnectionPanel connectionId={tabId} resource={resource} />;
}

function TabTransportMark() {
    return <ConnectionTransportMark connectionId={useTab().tabId} />;
}

function TabStatusDot() {
    return <ConnectionStatusDot connectionId={useTab().tabId} />;
}

/**
 * The connection tab kind, and what keeps its connections current while the window lives. The
 * page of an empty group goes with it: it is about connections. The tab is named only from its
 * row in the lateral, so it has no editor of its own.
 *
 * The tab is dirty while a composer holds an edit no save put back, or an operation written in it:
 * closing it by hand asks first, by the name of the item, because the composer dies with the tab.
 *
 * What it has open inside is the item its composer holds: the lateral marks that one in the
 * collection while the tab is in front, since the item has no tab of its own. What it has
 * mounted follows the file of the item while nothing is written over it.
 */
export function ConnectionTabKind() {
    useConnectionPushes();
    useScriptNotes();
    useConnectionConsole();
    useFollowedItems();

    return (
        <>
            <AskedSettingsDialog />
            <EmptyGroup>
                <NoConnectionOpen />
            </EmptyGroup>
            <TabKind
                closable
                dirty={composerHoldsUnsaved}
                holds={connectionHeld}
                icon="connection"
                id="connection"
                inside={composedItem}
                release={releaseConnection}
                save={saveComposed}
                section={CONNECTIONS_SECTION_ID}
                subscribeInside={subscribeComposedItems}
                subscribeTitles={subscribeConnectionTitles}
                title={connectionTitle}
                unsaved={composerAsks}
            >
                <TabIndicator>
                    <TabTransportMark />
                    <TabConflictMark />
                </TabIndicator>
                <TabBody>
                    <TabConnectionPanel />
                </TabBody>
                <TabStatus>
                    <TabStatusDot />
                </TabStatus>
            </TabKind>
        </>
    );
}
