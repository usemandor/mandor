import { useGivenDescription } from '@mandor/shell';

import { DocDescription } from './DocDescription.js';

/**
 * The description another feature gives, drawn as every description is: the viewer, editor and
 * page of a doc. The app writes this inside whoever gives it.
 */
export function GivenDescription() {
    const description = useGivenDescription();

    if (description === null) {
        return null;
    }

    return <DocDescription {...description} />;
}
