import { Card, Skeleton, SkeletonArea } from '@mandor/ui';

const NAMES = ['h-3 w-24', 'h-3 w-32', 'h-3 w-20'] as const;

/** The files of a change before they are read: the place they sit in, and each with its mark. */
export function ChangeFilesSkeleton() {
    return (
        <Card>
            <SkeletonArea>
                <div className="flex flex-col py-1" data-part="change-files-skeleton">
                    <span className="flex h-row items-center gap-gap-icon-text px-pad-control">
                        <Skeleton className="size-icon-sm" />
                        <Skeleton className="h-2.5 w-28" />
                    </span>
                    {NAMES.map((name) => (
                        <span
                            className="flex h-row items-center gap-gap-icon-text px-pad-control"
                            key={name}
                        >
                            <Skeleton className="h-2.5 w-6" />
                            <span className="min-w-0 flex-1">
                                <Skeleton className={name} />
                            </span>
                            <Skeleton className="size-icon-sm" />
                        </span>
                    ))}
                </div>
            </SkeletonArea>
        </Card>
    );
}
