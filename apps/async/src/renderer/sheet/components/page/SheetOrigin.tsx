import { useMessages } from '@mandor/i18n';
import { CollectionIcon } from '@mandor/icons';

type SheetOriginProps = {
    /** The channel a message names; empty when it names none. */
    channel?: string | undefined;
    collection: string;
    typeName: string;
};

/** What the item is and where it is kept, in one line under its name. */
export function SheetOrigin({ channel = '', collection, typeName }: SheetOriginProps) {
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
            <Channel channel={channel} />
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

function Channel({ channel }: { channel: string }) {
    const sheet = useMessages('sheet');

    if (channel === '') {
        return null;
    }

    return (
        <>
            <Dot />
            <span className="truncate">{sheet('channelOf', { channel })}</span>
        </>
    );
}
