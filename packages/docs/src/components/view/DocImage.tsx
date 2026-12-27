import { useState, type ReactNode } from 'react';

export type DocImageProps = {
    alt?: string | undefined;
    src?: string | undefined;
};

/**
 * An image of a doc, drawn while it loads. When the filter emptied its source, or the source
 * cannot be loaded, what stands in its place is the text that described it: the reader learns that
 * something was meant to be there, instead of finding a broken frame.
 */
export function DocImage({ alt, src }: DocImageProps): ReactNode {
    /** The source that did not load: another one is tried afresh. */
    const [failed, setFailed] = useState<string>();

    if (src === undefined || src === '' || src === failed) {
        return <span data-part="doc-image">{alt}</span>;
    }

    return (
        <img
            alt={alt ?? ''}
            data-part="doc-image"
            onError={() => {
                setFailed(src);
            }}
            src={src}
        />
    );
}
