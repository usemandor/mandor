import type { PropsWithChildren } from 'react';

type PageTitleProps = PropsWithChildren<{
    /** What the page names itself by to a reader of the screen. */
    id: string;
}>;

/** The name of a page, on the first line of its head. */
export function PageTitle({ children, id }: PageTitleProps) {
    return (
        <h1
            className="col-start-2 row-start-1 min-w-0 truncate text-2xl font-semibold text-text-primary"
            data-part="page-title"
            id={id}
        >
            {children}
        </h1>
    );
}
