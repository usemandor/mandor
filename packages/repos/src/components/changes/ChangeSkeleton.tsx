import { Card, Skeleton, SkeletonArea } from '@mandor/ui';

import { ChangeBody } from './ChangeBody.js';
import { ChangeBodyDiff } from './ChangeBodyDiff.js';
import { ChangeBodyFiles } from './ChangeBodyFiles.js';
import { ChangeDiffSkeleton } from './ChangeDiffSkeleton.js';
import { ChangeFilesSkeleton } from './ChangeFilesSkeleton.js';
import { ChangeHeaderSkeleton } from './ChangeHeaderSkeleton.js';
import { ChangeViewSwitch } from './ChangeViewSwitch.js';

/** A change before its first answer, piece by piece as it will be, so nothing moves after. */
export function ChangeSkeleton() {
    return (
        <>
            <ChangeHeaderSkeleton />
            <ChangeBody>
                <ChangeBodyFiles>
                    <ChangeFilesSkeleton />
                </ChangeBodyFiles>
                <ChangeBodyDiff>
                    <Card>
                        <ChangeBarSkeleton />
                        <SkeletonArea>
                            <ChangeDiffSkeleton />
                        </SkeletonArea>
                    </Card>
                </ChangeBodyDiff>
            </ChangeBody>
        </>
    );
}

/** Which file is compared, and the two ways of looking at it, which wait for nothing. */
function ChangeBarSkeleton() {
    return (
        <div
            className="flex shrink-0 items-center gap-gap-control border-b border-border-subtle px-pad-panel py-1"
            data-part="change-bar-skeleton"
        >
            <SkeletonArea>
                <span className="flex items-center gap-gap-control">
                    <Skeleton className="size-icon-sm" />
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-2.5 w-14" />
                </span>
            </SkeletonArea>
            <ChangeViewSwitch />
        </div>
    );
}
