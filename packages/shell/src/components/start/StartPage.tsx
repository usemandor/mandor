import { EmptyArea } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { MandorLogo } from './MandorLogo.js';

type StartPageProps = PropsWithChildren<{ label: string }>;

/**
 * What a group shows while it holds no tab: the mark of the product, faint, and under it what can
 * be started from here, in `EmptyActions` one group after another. Each app writes its own.
 */
export function StartPage({ children, label }: StartPageProps) {
    return (
        <div
            aria-label={label}
            className="flex min-h-0 min-w-0 flex-1 flex-col"
            data-part="start-page"
            role="group"
        >
            <EmptyArea>
                <div
                    className="flex items-center justify-center pb-gap-group text-surface-control"
                    data-part="start-page-mark"
                >
                    <MandorLogo />
                </div>
                {children}
            </EmptyArea>
        </div>
    );
}
