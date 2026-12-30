import { DiffGutter, DiffLine, Skeleton } from '@mandor/ui';

type PartShape = { name: string; lines: readonly string[] };

/** The parts of a difference: what each is called and how far its lines run. */
const PARTS: readonly PartShape[] = [
    { name: 'h-2.5 w-10', lines: ['h-2.5 w-20'] },
    { name: 'h-2.5 w-14', lines: ['h-2.5 w-36'] },
    { name: 'h-2.5 w-12', lines: ['h-2.5 w-64', 'h-2.5 w-72'] },
    { name: 'h-2.5 w-16', lines: ['h-2.5 w-24', 'h-2.5 w-44', 'h-2.5 w-32'] },
];

/** The lines of a difference before they are read, under the name of each part. */
export function ChangeDiffSkeleton() {
    return (
        <div className="flex flex-col py-1" data-part="change-diff-skeleton">
            {PARTS.map((part) => (
                <PartSkeleton key={part.name} part={part} />
            ))}
        </div>
    );
}

function PartSkeleton({ part }: { part: PartShape }) {
    return (
        <>
            <span className="flex items-center px-pad-panel pt-pad-control pb-1.5">
                <Skeleton className={part.name} />
            </span>
            {part.lines.map((line) => (
                <DiffLine key={line}>
                    <DiffGutter />
                    <span className="self-center">
                        <Skeleton className={line} />
                    </span>
                </DiffLine>
            ))}
        </>
    );
}
