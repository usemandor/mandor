import type { PropsWithChildren } from 'react';

type PageProps = PropsWithChildren<{
    /** The id of the title of the page, which names it. */
    'aria-labelledby': string;
}>;

/**
 * A page of the window: one centred column of reading width that scrolls in its panel. Its own
 * width, not the window's, says when it is narrow: two groups side by side halve it.
 */
export function Page({ 'aria-labelledby': labelledBy, children }: PageProps) {
    return (
        <section
            aria-labelledby={labelledBy}
            className="@container h-full min-h-0 min-w-0 overflow-y-auto"
            data-part="page"
        >
            <div className="px-pad-dialog pt-10 pb-gap-section">
                <div className="mx-auto flex w-full max-w-page flex-col" data-part="page-column">
                    {children}
                </div>
            </div>
        </section>
    );
}
