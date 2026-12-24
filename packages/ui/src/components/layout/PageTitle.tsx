import type { PropsWithChildren } from 'react';

type PageTitleProps = PropsWithChildren<{
    /** What the page names itself by to a reader of the screen. */
    id: string;
}>;

/** The name of a page. It gives way to the actions of the page, cut before they move. */
export function PageTitle({ children, id }: PageTitleProps) {
    return (
        <h1
            className="min-w-0 flex-1 truncate text-lg font-semibold text-text-primary"
            data-part="page-title"
            id={id}
        >
            {children}
        </h1>
    );
}
