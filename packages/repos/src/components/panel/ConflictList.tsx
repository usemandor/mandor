import { WarningIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import type { ConflictSummary } from '@mandor/ipc';
import { openConflicts } from '@mandor/shell';
import { EntryIcon, EntryName, EntryOpen, EntryText, PageEntry, PageList } from '@mandor/ui';

type ConflictListProps = { conflicts: readonly ConflictSummary[] };

/**
 * What waits for an answer, listed where the origins are managed: one row per file with the way to
 * it in the page of conflicts. It is not there while nothing clashes, so a quiet window shows no empty box.
 */
export function ConflictList({ conflicts }: ConflictListProps) {
    const messages = useMessages('origins');
    const conflictMessages = useMessages('conflicts');

    if (conflicts.length === 0) {
        return null;
    }

    return (
        <section
            aria-label={messages('conflictsList')}
            className="mt-7 flex flex-col"
            data-part="conflict-list"
        >
            <h2 className="text-sm font-semibold text-text-primary">
                {messages('conflictsHeading')}
            </h2>
            <PageList>
                {conflicts.map((conflict) => (
                    <PageEntry active={false} key={conflict.id} part="conflict-list-row">
                        <EntryIcon>
                            <span className="flex items-center text-text-warning">
                                <WarningIcon size="lg" />
                            </span>
                        </EntryIcon>
                        <EntryText>
                            <EntryName>
                                {conflict.name === ''
                                    ? conflictMessages('unnamedFile')
                                    : conflict.name}
                            </EntryName>
                        </EntryText>
                        <EntryOpen
                            onOpen={() => {
                                openConflicts(conflict.id);
                            }}
                            open={false}
                            openedLabel=""
                            openLabel={messages('resolveConflict')}
                        />
                    </PageEntry>
                ))}
            </PageList>
        </section>
    );
}
