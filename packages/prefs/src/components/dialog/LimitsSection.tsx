import { PreferenceRows } from './PreferenceRows.js';

/**
 * What can stop somebody's work, each limit theirs to raise: what an import takes, how much of a
 * body or a message is drawn, and how far a schema or a search goes.
 */
export function LimitsSection() {
    return (
        <div className="flex flex-col gap-gap-section" data-part="limits-section">
            <PreferenceRows section="limits-import" titleKey="preferences:limitsImportGroup" />
            <PreferenceRows section="limits-payloads" titleKey="preferences:limitsPayloadGroup" />
            <PreferenceRows section="limits-search" titleKey="preferences:limitsSearchGroup" />
        </div>
    );
}
