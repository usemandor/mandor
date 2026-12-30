import { Skeleton } from './Skeleton.js';

/** How far each line of the shape runs: a short text, no two lines alike. */
const LINES = ['third', 'two-thirds', 'half', 'three-quarters', 'two-fifths'] as const;

/** The shape of a short text, where one is about to be. */
export function TextSkeleton() {
    return (
        <div
            aria-hidden="true"
            className="flex flex-col items-start gap-gap-control px-pad-panel py-2"
            data-part="text-skeleton"
        >
            {LINES.map((width) => (
                <Skeleton key={width} width={width} />
            ))}
        </div>
    );
}
