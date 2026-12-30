import { useMessages } from '@mandor/i18n';
import { shellStore, windowSurface } from '@mandor/shell';
import { IconButton } from '@mandor/ui';

/**
 * The way to the history from the top corner of the answer: the same place before a send, while
 * one is on its way and beside its answer.
 */
export function HistoryIconButton() {
    const commands = useMessages('commands');

    return (
        <IconButton
            icon="history"
            label={commands('openHistory')}
            onClick={() => {
                windowSurface('history')?.open(shellStore.getState());
            }}
            size="sm"
        />
    );
}
