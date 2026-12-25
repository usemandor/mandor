import { CheckIcon } from '@mandor/icons';

/** The mark of a row that is in. */
export function CardDoneMark() {
    return (
        <span
            aria-hidden="true"
            className="flex size-4 shrink-0 items-center justify-center"
            data-part="card-done-mark"
        >
            <CheckIcon size="sm" />
        </span>
    );
}
