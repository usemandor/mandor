import { useLimitBytes } from '@mandor/prefs';
import { useCopyText } from '@mandor/shell';
import { detectedFormat, EditorRailFrame, useRemembered } from '@mandor/ui';
import { useId, useMemo } from 'react';

import { EventBand } from './EventBand.js';
import { bodyContentOf } from './lib/body-content.js';
import { defaultFormatOf, hasLines, type BodyFormat } from './lib/body-formats.js';
import type { HeardEvent } from './lib/heard-events.js';
import { nothingMore } from './lib/nothing-more.js';
import { ResponseBodyNote } from './ResponseBodyNote.js';
import { ResponseBodyRail } from './ResponseBodyRail.js';
import { ResponseBodyView } from './ResponseBodyView.js';

/** An event is text by definition, and the stream that carries it is always UTF-8. */
const ENCODER = new TextEncoder();

type EventDetailProps = {
    event: HeardEvent;
    onClose: () => void;
};

/**
 * One event read whole: what it is over it, and what it carries in the reader a body has, laid
 * out and coloured as what it turns out to be. A format picked holds for the event it was picked
 * on: the next one opens on its own.
 */
export function EventDetail({ event, onClose }: EventDetailProps) {
    const copy = useCopyText();
    const id = useId();
    const limit = useLimitBytes('limits.formatMb');
    const [picked, setPicked] = useRemembered<{ format: BodyFormat; seq: number } | null>(
        'event-format',
        null,
    );
    const [wrap, setWrap] = useRemembered('event-wrap', true);
    const bytes = useMemo(() => ENCODER.encode(event.data), [event.data]);
    const kind = useMemo(() => detectedFormat(event.data), [event.data]);
    const laidOut = bytes.length <= limit;
    const format = picked?.seq === event.seq ? picked.format : defaultFormatOf(kind);
    const content = useMemo(
        () =>
            bodyContentOf({
                bytes,
                charset: 'utf-8',
                complete: true,
                format,
                kind,
                laidOut,
                preview: false,
                type: '',
            }),
        [bytes, format, kind, laidOut],
    );

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="event-detail">
            <EventBand bytes={bytes.length} event={event} onClose={onClose} />
            <div className="min-h-0 flex-1">
                <EditorRailFrame>
                    <div className="min-h-0 min-w-0" data-format={format} data-part="event-content">
                        <ResponseBodyView
                            content={content}
                            format={format}
                            modelKey={`response-event-${id}-${String(event.seq)}`}
                            onNearEnd={nothingMore}
                            preview={false}
                            total={bytes.length}
                            wrap={wrap}
                        />
                    </div>
                    <ResponseBodyRail
                        actions={{
                            copy:
                                content.text === ''
                                    ? null
                                    : () => {
                                          copy(content.text);
                                      },
                            save: null,
                            setFormat: (next) => {
                                setPicked({ format: next, seq: event.seq });
                            },
                            setPreview: nothingMore,
                            setWrap,
                        }}
                        show={{ format, preview: null, wrap: hasLines(format) ? wrap : null }}
                    />
                </EditorRailFrame>
            </div>
            <ResponseBodyNote
                onLoadMore={nothingMore}
                progress={{ laidOut, loaded: bytes.length, total: bytes.length }}
            />
        </div>
    );
}
