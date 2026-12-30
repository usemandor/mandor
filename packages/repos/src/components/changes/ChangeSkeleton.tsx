import { useMessages } from '@mandor/i18n';
import { Card, Skeleton, SkeletonArea, TextSkeleton } from '@mandor/ui';

import { ChangeBody } from './ChangeBody.js';
import { ChangeBodyDiff } from './ChangeBodyDiff.js';
import { ChangeBodyFiles } from './ChangeBodyFiles.js';

/** A change before its first answer, card by card, so nothing moves when it comes in. */
export function ChangeSkeleton() {
    const messages = useMessages('changes');

    return (
        <>
            <Card size="content">
                <div className="flex h-16 flex-col" data-part="change-header-skeleton">
                    <SkeletonArea label={messages('reading')}>
                        <div
                            className="flex flex-1 flex-col justify-center gap-gap-group px-pad-panel"
                            data-part="change-header-skeleton-lines"
                        >
                            <Skeleton width="third" />
                            <Skeleton width="two-fifths" />
                        </div>
                    </SkeletonArea>
                </div>
            </Card>
            <ChangeBody>
                <ChangeBodyFiles>
                    <Card>
                        <SkeletonArea label={messages('filesLabel')}>
                            <TextSkeleton />
                        </SkeletonArea>
                    </Card>
                </ChangeBodyFiles>
                <ChangeBodyDiff>
                    <Card>
                        <SkeletonArea label={messages('diffLabel')}>
                            <TextSkeleton />
                        </SkeletonArea>
                    </Card>
                </ChangeBodyDiff>
            </ChangeBody>
        </>
    );
}
