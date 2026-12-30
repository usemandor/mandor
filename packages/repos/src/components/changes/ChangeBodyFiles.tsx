import type { PropsWithChildren } from 'react';

/** The place of the files of a change in its body. */
export function ChangeBodyFiles({ children }: PropsWithChildren) {
    return (
        <div
            className="flex h-44 shrink-0 flex-col @xl:h-auto @xl:w-60"
            data-part="change-body-files"
        >
            {children}
        </div>
    );
}
