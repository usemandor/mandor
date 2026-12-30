import { useMessages } from '@mandor/i18n';
import { Skeleton, SkeletonArea } from '@mandor/ui';

/** How far the title of each change of the shape runs. */
const TITLES = ['two-thirds', 'half', 'three-quarters', 'two-fifths'] as const;

/** The timeline before its first answer: what a change did, over who made it. */
export function ChangeRowsSkeleton() {
    const messages = useMessages('changes');

    return (
        <SkeletonArea label={messages('reading')}>
            {TITLES.map((title) => (
                <div
                    className="flex shrink-0 flex-col gap-gap-control px-pad-panel py-2"
                    data-part="change-row-skeleton"
                    key={title}
                >
                    <Skeleton width={title} />
                    <Skeleton width="third" />
                </div>
            ))}
        </SkeletonArea>
    );
}
