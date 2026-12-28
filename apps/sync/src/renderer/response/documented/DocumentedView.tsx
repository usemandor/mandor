import { DocumentedContext } from './documented-context.js';
import { DocumentedList } from './DocumentedList.js';
import { DocumentedPreview } from './DocumentedPreview.js';
import type { DocumentedResponses } from './documented-responses.js';

/**
 * The responses a request may get: the list of them, its own first and those of each level above
 * after, and under it the inherited one in sight, read only.
 */
export function DocumentedView(view: DocumentedResponses) {
    return (
        <DocumentedContext value={view}>
            <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="documented-responses">
                <DocumentedList />
                <DocumentedPreview />
            </div>
        </DocumentedContext>
    );
}
