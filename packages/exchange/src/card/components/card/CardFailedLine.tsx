import { ErrorIcon } from '@mandor/icons';
import { RowLabel, Tooltip } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

type CardFailedLineProps = PropsWithChildren<{
    /** What main adds about why, when it has something to add. */
    detail?: string | undefined;
    name: string;
    why: string;
}>;

/** A row that did not get through: its name, why, and what can be done, which is the child. */
export function CardFailedLine({ children, detail, name, why }: CardFailedLineProps) {
    return (
        <div
            className="flex items-start gap-gap-icon-text border border-transparent py-1 ps-2.5 pe-1 text-sm"
            data-part="card-line"
        >
            <span
                aria-hidden="true"
                className="mt-0.5 flex size-4 shrink-0 items-center justify-center text-text-error"
            >
                <ErrorIcon size="sm" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col leading-5">
                <RowLabel>{name}</RowLabel>
                <FailedReason detail={detail} why={why} />
            </span>
            {children}
        </div>
    );
}

type FailedReasonProps = {
    detail: string | undefined;
    why: string;
};

/** Why, and in a tooltip what main adds about it when it has something to add. */
function FailedReason({ detail, why }: FailedReasonProps) {
    if (detail === undefined) {
        return <span className="text-text-secondary">{why}</span>;
    }

    return (
        <Tooltip content={detail}>
            <span className="text-text-secondary">{why}</span>
        </Tooltip>
    );
}
