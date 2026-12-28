import { useMessages } from '@mandor/i18n';
import type { ChangedEntity } from '@mandor/schema';
import { selectConflictFor, useShellStore } from '@mandor/shell';
import { Button, StatusDot } from '@mandor/ui';

type EnvironmentConflictProps = {
    entity: ChangedEntity;
    onResolve: (conflictId: string) => void;
};

/**
 * The mark of an environment whose changes clash, which is also the way to the page that answers
 * them: the list stands in a dialog, so the row has no menu to carry that line.
 */
export function EnvironmentConflict({ entity, onResolve }: EnvironmentConflictProps) {
    const messages = useMessages('shell');
    const id = useShellStore((state) => selectConflictFor(state, entity)?.id);

    if (id === undefined) {
        return null;
    }

    return (
        <Button
            onClick={(event) => {
                event.stopPropagation();
                onResolve(id);
            }}
            size="sm"
            variant="ghost"
        >
            <StatusDot label={messages('conflictMark')} state="warning" />
        </Button>
    );
}
