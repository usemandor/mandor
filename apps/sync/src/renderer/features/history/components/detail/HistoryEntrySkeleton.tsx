import { useMessages } from '@mandor/i18n';
import { Card, Skeleton, SkeletonArea } from '@mandor/ui';

const LINES = ['h-2.5 w-1/3', 'h-2.5 w-2/3', 'h-2.5 w-1/2', 'h-2.5 w-3/5', 'h-2.5 w-2/5'] as const;

/** A send before it is read: what it was, over the request and the response. */
export function HistoryEntrySkeleton() {
    const labels = useMessages('history');

    return (
        <div
            className="flex h-full min-h-0 min-w-0 flex-col gap-gap-gutter"
            data-part="history-entry-skeleton"
        >
            <Card size="content">
                <div className="flex h-14 flex-col" data-part="history-send-skeleton">
                    <SkeletonArea label={labels('sentCard')}>
                        <span className="flex flex-1 items-center gap-gap-control px-pad-panel">
                            <span className="flex min-w-0 flex-1 flex-col gap-gap-control">
                                <span className="flex items-center gap-gap-control">
                                    <Skeleton className="h-3 w-8" />
                                    <Skeleton className="h-3 w-72" />
                                </span>
                                <span className="flex items-center gap-gap-control">
                                    <Skeleton className="h-2.5 w-12" />
                                    <Skeleton className="h-2.5 w-10" />
                                    <Skeleton className="h-2.5 w-24" />
                                </span>
                            </span>
                            <Skeleton className="h-control w-32" />
                        </span>
                    </SkeletonArea>
                </div>
            </Card>
            <div
                className="flex min-h-0 flex-1 items-stretch gap-gap-gutter"
                data-part="history-sides-skeleton"
            >
                <SideSkeleton />
                <SideSkeleton />
            </div>
        </div>
    );
}

/** One side of a send: its strip of sections, and a text under it. */
function SideSkeleton() {
    return (
        <Card>
            <SkeletonArea>
                <span className="flex h-tab shrink-0 items-center gap-gap-group px-pad-panel">
                    <Skeleton className="h-2.5 w-14" />
                    <Skeleton className="h-2.5 w-10" />
                    <Skeleton className="h-2.5 w-14" />
                </span>
                <span className="flex flex-col gap-gap-group p-pad-panel">
                    {LINES.map((line) => (
                        <Skeleton className={line} key={line} />
                    ))}
                </span>
            </SkeletonArea>
        </Card>
    );
}
