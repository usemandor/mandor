import { useMessages } from '@mandor/i18n';
import { DiffCodeEditor, EmptyState, IconButton } from '@mandor/ui';

import { ResponseStatus } from '../ResponseStatus.js';
import type { DocumentedAnswer, DocumentedComparison } from './documented-responses.js';

/** What came set against the inherited response, and the way to take it as one of its own. */
export function DocumentedComparisonView({ compare, onAccept }: DocumentedAnswer) {
    const labels = useMessages('requests');
    const compared = compare();

    return (
        <div className="flex h-full min-h-0 flex-col" data-part="documented-comparison">
            <div className="flex h-section shrink-0 items-center gap-gap-control px-pad-panel text-sm">
                <span className="text-text-secondary">{labels('exampleReceived')}</span>
                <ResponseStatus status={compared.status} statusText={compared.statusText} />
                <Accept onAccept={onAccept} same={compared.same} />
            </div>
            <ComparedBody {...compared} />
        </div>
    );
}

type AcceptProps = Pick<DocumentedAnswer, 'onAccept'> & Pick<DocumentedComparison, 'same'>;

function Accept({ onAccept, same }: AcceptProps) {
    const labels = useMessages('requests');

    if (same) {
        return null;
    }

    return (
        <IconButton
            className="ms-auto text-text-accent"
            icon="check"
            label={labels('exampleAccept')}
            onClick={onAccept}
            size="sm"
        />
    );
}

function ComparedBody({ expected, language, received, same, unread }: DocumentedComparison) {
    const labels = useMessages('requests');

    if (unread) {
        return (
            <EmptyState
                description={labels('exampleBodyUncheckedHint')}
                icon="info"
                title={labels('exampleBodyUnchecked')}
            />
        );
    }

    if (same) {
        return (
            <EmptyState
                description={labels('exampleNoDifferencesHint')}
                icon="check"
                title={labels('exampleNoDifferences')}
            />
        );
    }

    return (
        <div className="min-h-0 flex-1">
            <DiffCodeEditor
                inline
                labels={{
                    editor: labels('exampleDiff'),
                    modified: labels('exampleReceived'),
                    original: labels('examplePanelLabel'),
                }}
                language={language}
                lineNumbers="off"
                modelKey="inherited"
                modified={received}
                original={expected}
                readOnly
                wrap
            />
        </div>
    );
}
