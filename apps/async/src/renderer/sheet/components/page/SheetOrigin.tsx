import { CollectionIcon } from '@mandor/icons';

type SheetOriginProps = {
    collection: string;
    /** Where a message goes; empty when it names nothing of its own. */
    detail?: string | undefined;
    typeName: string;
};

/** What the item is and where it is kept, in one line under its name. */
export function SheetOrigin({ collection, detail = '', typeName }: SheetOriginProps) {
    return (
        <p
            className="flex min-w-0 items-center gap-gap-icon-text text-sm text-text-secondary"
            data-part="sheet-origin"
        >
            <span className="shrink-0">{typeName}</span>
            <Dot />
            <span aria-hidden="true" className="flex shrink-0 items-center">
                <CollectionIcon />
            </span>
            <span className="truncate">{collection}</span>
            <Detail detail={detail} />
        </p>
    );
}

function Dot() {
    return (
        <span aria-hidden="true" className="shrink-0">
            •
        </span>
    );
}

function Detail({ detail }: { detail: string }) {
    if (detail === '') {
        return null;
    }

    return (
        <>
            <Dot />
            <span className="truncate">{detail}</span>
        </>
    );
}
