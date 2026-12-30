import { useMessages } from '@mandor/i18n';
import { Card, Skeleton, SkeletonArea } from '@mandor/ui';

/** The header of a change before it is read: its title, its facts and the button to go back. */
export function ChangeHeaderSkeleton() {
    const messages = useMessages('changes');

    return (
        <Card size="content">
            <div className="flex h-16 flex-col" data-part="change-header-skeleton">
                <SkeletonArea label={messages('reading')}>
                    <div
                        className="flex flex-1 items-center gap-gap-control px-pad-panel"
                        data-part="change-header-skeleton-row"
                    >
                        <span className="flex min-w-0 flex-1 flex-col gap-gap-control">
                            <Skeleton className="h-3.5 w-48" />
                            <span className="flex items-center gap-gap-group">
                                <Skeleton className="size-4 rounded-full" />
                                <Skeleton className="h-2.5 w-24" />
                                <Skeleton className="h-2.5 w-16" />
                                <Skeleton className="h-2.5 w-14" />
                                <Skeleton className="h-2.5 w-12" />
                            </span>
                        </span>
                        <Skeleton className="h-control w-24" />
                    </div>
                </SkeletonArea>
            </div>
        </Card>
    );
}
