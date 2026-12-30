import { useEditorIssueMessage, useMessages } from '@mandor/i18n';
import { useCalledSchema, useModelNote } from '@mandor/models';
import { arrivedType, type HttpResponse, type RequestExample } from '@mandor/schema';
import { fireAndForget, useFailureToast, useKeepTab } from '@mandor/shell';
import { useToast } from '@mandor/ui';
import { withSchemaChecker } from '@mandor/validate';

import { syncBridge } from '../../../app/sync-bridge.js';
import { acceptedExample } from '../lib/compare/accept-received.js';
import { firstViolation } from '../lib/compare/first-violation.js';
import { editExample, exampleShown } from '../lib/example-draft-write.js';
import { bodyUnread } from '../lib/example-of.js';
import type { SendEntry } from '../responses.slice.js';

type ReviewOptions = {
    /** Called when the answer was taken and the schema still refuses a value of it. */
    onSchemaLeft?: (() => void) | undefined;
    /** The schema the answer is set against, as the tab shows it. */
    schema?: string | undefined;
};

export type ExampleReview = {
    /** Takes the answer received as the answer the example expects. */
    accept: () => void;
};

/**
 * What a person does with the difference an example shows: take what came, all of it, with every
 * secret hidden by main first; if main refuses, the example stays as it was. It is an edit of the
 * example, kept as a draft until it is saved.
 */
export function useExampleReview(
    resource: string,
    entry: SendEntry,
    options: ReviewOptions = {},
): ExampleReview {
    const labels = useMessages('requests');
    const say = useEditorIssueMessage();
    const { notify } = useToast();
    const tell = useFailureToast();
    const keep = useKeepTab();
    const judged = useCalledSchema(options.schema);
    const modelNote = useModelNote(judged.unchecked);

    function edit(next: (current: RequestExample) => RequestExample): void {
        // Read now, not at render: main answers later, and the person kept typing meanwhile.
        const current = exampleShown(resource);

        if (current === undefined) {
            return;
        }

        // An edited example is no longer a look the next click replaces.
        keep();
        editExample(resource, next(current));
    }

    /** The example was updated and part of what came was set against nothing. */
    function warn(detail: string): void {
        notify({ detail, title: labels('exampleAccepted'), tone: 'warning' });
    }

    function unchecked(): string {
        return modelNote === undefined
            ? labels('exampleAcceptedUnappliedDetail')
            : labels('exampleAcceptedModelDetail', { note: modelNote });
    }

    async function take(received: HttpResponse): Promise<void> {
        const hidden = await syncBridge.request.hideSecrets(received);

        if (!hidden.ok) {
            tell(hidden.error.code);

            return;
        }

        edit((current) => acceptedExample(current, hidden.value));

        if (bodyUnread(hidden.value)) {
            warn(labels('exampleAcceptedUncheckedDetail'));

            return;
        }

        withSchemaChecker(() => {
            // The example now says the type that came.
            const type = arrivedType(hidden.value);
            const left = firstViolation(judged.text, hidden.value, type);

            if (left === 'unchecked' || (left === undefined && !judged.whole)) {
                warn(unchecked());

                return;
            }

            if (left !== undefined) {
                options.onSchemaLeft?.();
            }

            notify({
                detail:
                    left === undefined
                        ? labels('exampleAcceptedDetail')
                        : labels('exampleAcceptedSchemaDetail', {
                              path: left.path,
                              rule: say(left.rule.message, left.rule),
                          }),
                title: labels(left === undefined ? 'exampleAccepted' : 'exampleAcceptedSchema'),
                tone: left === undefined ? 'success' : 'warning',
            });
        });
    }

    return {
        accept: () => {
            if (entry.state === 'done') {
                fireAndForget(take(entry.response));
            }
        },
    };
}
