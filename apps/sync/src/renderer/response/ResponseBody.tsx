import { useMessages } from '@mandor/i18n';
import { useLimitBytes } from '@mandor/prefs';
import { charsetOf, declaredTypeOf, type HttpResponse } from '@mandor/schema';
import { useCopyText } from '@mandor/shell';
import { EditorRailFrame, EmptyState } from '@mandor/ui';
import { useEffect, useMemo } from 'react';

import { useBodyShow } from './hooks/useBodyShow.js';
import { useBodyWindow, type BodyReading } from './hooks/useBodyWindow.js';
import { useSaveBody } from './hooks/useSaveBody.js';
import { textSampleOf } from './lib/body-bytes.js';
import { bodyContentOf } from './lib/body-content.js';
import { bodyKindOf, contentTypeOf } from './lib/body-views.js';
import { ResponseBodyNote } from './ResponseBodyNote.js';
import { ResponseBodyRail } from './ResponseBodyRail.js';
import { ResponseBodyView } from './ResponseBodyView.js';

type ResponseBodyProps = {
    resource: string;
    response: HttpResponse;
};

/**
 * The body of a response in the format the reader picks, or drawn as a browser would. What it is
 * comes from the type the server gave and, failing that, from the start of the bytes; the format
 * it opens on and whether it opens drawn follow from that. A body that went to disk is read a
 * window at a time as the reader gets to the end of what is in, and all of it when it is drawn.
 */
export function ResponseBody({ resource, response }: ResponseBodyProps) {
    const body = useBodyWindow(response.body);

    // The editor stands where it was left only over the text it was left in.
    if (body.returning) {
        return <div className="h-full min-h-0" data-part="response-body" />;
    }

    return <ReadBody body={body} resource={resource} response={response} />;
}

/** What is in of the body, in the format asked for. */
function ReadBody({ body, resource, response }: ResponseBodyProps & { body: BodyReading }) {
    const labels = useMessages('requests');
    const copy = useCopyText();
    const type = contentTypeOf(response);
    const charset = charsetOf(declaredTypeOf(response));
    const sample = useMemo(() => textSampleOf(body.bytes, charset), [body.bytes, charset]);
    const kind = bodyKindOf(type, sample);
    const limit = useLimitBytes('limits.formatMb');
    const laidOut = body.total <= limit;
    const { format, preview, previewable, setFormat, setPreview, setWrap, wrap } = useBodyShow(
        kind,
        laidOut,
    );
    const complete = body.bytes.length >= body.total;
    const content = useMemo(
        () =>
            bodyContentOf({
                bytes: body.bytes,
                charset,
                complete,
                format,
                kind,
                laidOut,
                preview,
                type,
            }),
        [body.bytes, charset, complete, format, kind, laidOut, preview, type],
    );
    const save = useSaveBody(response, kind);
    const { loadMore } = body;
    const wantsAll = preview && !complete && body.error === null;
    /** Each window that arrives asks for the next one, so it is what the effect follows. */
    const loaded = body.bytes.length;

    useEffect(() => {
        if (wantsAll) {
            loadMore();
        }
    }, [loadMore, wantsAll, loaded]);

    if (body.total === 0) {
        return (
            <EmptyState
                description={labels('bodyEmpty')}
                icon="doc"
                title={labels('bodyEmptyTitle')}
            />
        );
    }

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="response-body">
            <BodyError error={body.error} />
            <div className="min-h-0 flex-1">
                <EditorRailFrame>
                    <div className="min-h-0 min-w-0" data-part="response-body-view">
                        <ResponseBodyView
                            content={content}
                            format={format}
                            modelKey={`response-body-${resource}`}
                            onNearEnd={loadMore}
                            preview={preview}
                            total={body.total}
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
                            save,
                            setFormat,
                            setPreview,
                            setWrap,
                        }}
                        show={{
                            format,
                            preview: previewable ? preview : null,
                            wrap: preview || format === 'hex' ? null : wrap,
                        }}
                    />
                </EditorRailFrame>
            </div>
            <ResponseBodyNote
                onLoadMore={loadMore}
                progress={{ laidOut, loaded: body.bytes.length, total: body.total }}
            />
        </div>
    );
}

function BodyError({ error }: Pick<BodyReading, 'error'>) {
    const errors = useMessages('errors');

    if (error === null) {
        return null;
    }

    return (
        <span className="px-pad-panel pb-gap-tight text-xs text-text-error">{errors(error)}</span>
    );
}
