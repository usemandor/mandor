import { Skeleton, SkeletonArea } from '@mandor/ui';

/** How far the title of each change runs, no two in a row alike. */
const TITLES = [
    'h-3 w-3/5',
    'h-3 w-2/5',
    'h-3 w-3/4',
    'h-3 w-1/2',
    'h-3 w-2/3',
    'h-3 w-1/3',
    'h-3 w-4/5',
    'h-3 w-5/12',
] as const;

/** The timeline before its first answer: a day, and its changes on the line that joins them. */
export function ChangeRowsSkeleton() {
    return (
        <SkeletonArea>
            <div
                className="flex h-row shrink-0 items-center gap-gap-icon-text px-pad-control"
                data-part="change-day-skeleton"
            >
                <Skeleton className="size-icon-sm rounded-full" />
                <Skeleton className="h-2.5 w-32" />
            </div>
            {TITLES.map((title) => (
                <ChangeRowSkeleton key={title} title={title} />
            ))}
        </SkeletonArea>
    );
}

/** A change: its dot on the line, its title, and who made it and when. */
function ChangeRowSkeleton({ title }: { title: string }) {
    return (
        <div
            className="flex h-row-pair shrink-0 items-center gap-gap-icon-text px-pad-control"
            data-part="change-row-skeleton"
        >
            <span
                className="relative flex w-4 shrink-0 items-center justify-center self-stretch"
                data-part="change-row-skeleton-dot"
            >
                <span className="absolute inset-y-0 w-px bg-border-subtle" />
                <Skeleton className="relative size-2 rounded-full" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-gap-tight">
                <Skeleton className={title} />
                <span className="flex items-center gap-gap-tight">
                    <Skeleton className="size-4 rounded-full" />
                    <Skeleton className="h-2.5 w-16" />
                </span>
            </span>
        </div>
    );
}
