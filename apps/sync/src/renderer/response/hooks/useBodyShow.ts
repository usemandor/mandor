import { useRemembered } from '@mandor/ui';
import { use } from 'react';

import {
    defaultFormatOf,
    previewableOf,
    previewsFirst,
    type BodyFormat,
} from '../lib/body-formats.js';
import type { BodyKind } from '../lib/body-views.js';
import { HeardContext } from '../lib/heard-context.js';

/**
 * How the reader asked to see a body, over what the body is. Until they pick, a body opens on its
 * own format, drawn only when it is an image or a list of events; a format picked takes it out of the drawing, since
 * it is that format they asked to read. A body that cannot be drawn never is, whatever was asked.
 * The tab keeps what was asked while another one covers it.
 */
export function useBodyShow(kind: BodyKind, laidOut: boolean) {
    /** Events heard as they arrived are listed as they are, with no byte of the body read. */
    const heard = use(HeardContext) !== undefined;
    const [chosen, setChosen] = useRemembered<BodyFormat | null>('body-format', null);
    const [drawn, setDrawn] = useRemembered<boolean | null>('body-drawn', null);
    const [wrap, setWrap] = useRemembered('body-wrap', true);
    const previewable = previewableOf(kind, laidOut);
    const preview = previewable && (drawn ?? previewsFirst(kind, laidOut || heard));

    return {
        format: chosen ?? defaultFormatOf(kind),
        /** The list on screen is the one heard, which the body has no part in. */
        listed: preview && heard,
        preview,
        previewable,
        setFormat: (format: BodyFormat) => {
            setChosen(format);
            setDrawn(false);
        },
        setPreview: setDrawn,
        setWrap,
        wrap,
    };
}
