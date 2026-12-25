import type { PropsWithChildren } from 'react';

/** Where the cards of the bottom corner stand, over the work and under the dialogs. */
export function CornerStack({ children }: PropsWithChildren) {
    return <div data-part="corner-stack">{children}</div>;
}
