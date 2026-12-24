import { useLanguage, useMessages, formatBytes } from '@mandor/i18n';
import { Button } from '@mandor/ui';

/** How much of the body is in, and whether the viewer gave up laying it out. */
export type ResponseBodyProgress = {
    laidOut: boolean;
    loaded: number;
    total: number;
};

type ResponseBodyNoteProps = {
    onLoadMore: () => void;
    progress: ResponseBodyProgress;
};

/**
 * The line at the foot of a body that is not whole or not laid out: how much of it arrived, that
 * it was too big to lay out, and what asks for the rest. A body that is complete and laid out has
 * no line, so nothing stands under it.
 */
export function ResponseBodyNote({ onLoadMore, progress }: ResponseBodyNoteProps) {
    const partial = progress.loaded < progress.total;

    if (!partial && progress.laidOut) {
        return null;
    }

    return (
        <div
            className="flex h-row shrink-0 items-center gap-gap-control border-t border-border-subtle px-pad-panel text-xs text-text-secondary"
            data-part="response-body-note"
        >
            <div className="me-auto flex min-w-0 items-center gap-gap-control">
                <LoadedNote partial={partial} progress={progress} />
                <TooBigNote laidOut={progress.laidOut} />
            </div>
            <LoadMoreButton onLoadMore={onLoadMore} partial={partial} />
        </div>
    );
}

function LoadedNote({ partial, progress }: { partial: boolean; progress: ResponseBodyProgress }) {
    const labels = useMessages('requests');
    const language = useLanguage();

    if (!partial) {
        return null;
    }

    return (
        <span className="truncate">
            {labels('bodyProgress', {
                loaded: formatBytes(progress.loaded, language),
                total: formatBytes(progress.total, language),
            })}
        </span>
    );
}

function TooBigNote({ laidOut }: { laidOut: boolean }) {
    const labels = useMessages('requests');

    if (laidOut) {
        return null;
    }

    return <span className="truncate">{labels('bodyTooBig')}</span>;
}

function LoadMoreButton({ onLoadMore, partial }: { onLoadMore: () => void; partial: boolean }) {
    const labels = useMessages('requests');

    if (!partial) {
        return null;
    }

    return (
        <Button onClick={onLoadMore} size="sm" variant="ghost">
            {labels('loadMore')}
        </Button>
    );
}
