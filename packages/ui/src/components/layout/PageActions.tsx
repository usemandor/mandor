import type { PropsWithChildren } from 'react';

/**
 * What acts on a whole page, at the end of its title line. The box has no height of its own, so
 * the controls sit centred on the title and never push the sentence below it away.
 */
export function PageActions({ children }: PropsWithChildren) {
    return (
        // band-policy: title-line — no height of its own, so the controls centre on the title
        // line and the sentence below keeps its distance.
        <div className="flex h-0 shrink-0 items-center gap-gap-control" data-part="page-actions">
            {children}
        </div>
    );
}
