import { useMessages } from '@mandor/i18n';
import { fireAndForget, useFailureToast, useTab } from '@mandor/shell';
import { useEffect } from 'react';
import { useStore } from 'zustand';

import { docsStore } from '../../docs-store.js';
import { useDocTabView } from '../../hooks/useDocTabView.js';
import { loadDocText } from '../../lib/load-doc-text.js';
import { scheduleDocWrite } from '../../lib/pending-doc-write.js';
import { DocSurface } from '../surface/DocSurface.js';

/**
 * The thin half of the doc surface: it finds the text, says which side of it is showing and
 * hands every change to whoever writes it. Everything it knows about the file it read off the
 * resource, so the same file open in two groups is two of these over one entry of the store,
 * and the model behind them is one as well. How it is being shown is the tab's alone, and the
 * session keeps it.
 *
 * Both sides draw the text of the store and not the file, so crossing between them shows what
 * was typed a moment ago whether or not the pause has written it yet.
 */
export function DocTab() {
    const { keep, resource, tabId } = useTab();
    const messages = useMessages('docs');
    const notifyFailure = useFailureToast();
    const text = useStore(docsStore, (state) => state.texts[resource]);
    const [view, setView] = useDocTabView(resource, tabId, text);

    useEffect(() => {
        fireAndForget(loadDocText(resource));
    }, [resource]);

    if (text === undefined) {
        return <div className="h-full min-h-0" data-part="doc-tab" />;
    }

    return (
        <div className="h-full min-h-0" data-part="doc-tab">
            <DocSurface
                doc={{
                    label: messages('editor'),
                    modelKey: resource,
                    onChange: (next) => {
                        // A doc being written is no longer a look: the next click keeps it.
                        keep();
                        scheduleDocWrite(resource, next, (code) => {
                            notifyFailure(code);
                        });
                    },
                    place: tabId,
                    value: text,
                }}
                onView={setView}
                view={view}
            />
        </div>
    );
}
