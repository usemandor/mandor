import type { PropsWithChildren } from 'react';

/** A column of the gutter: the number of the line on one side, or the sign that stands for it. */
export function DiffGutter({ children }: PropsWithChildren) {
    return (
        <span
            className="w-11 shrink-0 pe-3 text-end tabular-nums select-none"
            data-part="diff-gutter"
        >
            {children}
        </span>
    );
}
