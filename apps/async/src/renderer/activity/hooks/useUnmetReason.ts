import { useEditorIssueMessage, useMessages } from '@mandor/i18n';
import { useModelNote } from '@mandor/models';

import type { ConnectionMessageEntry } from '../activity-entry.js';
import { callFrameFacts } from '../lib/call-words.js';
import { useInboundVerdict } from './useInboundVerdict.js';

/**
 * What is wrong with a frame, or nothing: that a message of a call could not be read, the seal
 * main stamped on the frame that left, or the first refusal of the one that arrived against the
 * schema its item promised. A frame that left without being checked says that, and no more.
 */
export function useUnmetReason(entry: ConnectionMessageEntry): string | undefined {
    const messages = useMessages('connections');
    const say = useEditorIssueMessage();
    const inbound = useInboundVerdict(entry);
    const note = useModelNote(inbound.unchecked);
    const [issue] = inbound.issues;
    const title = messages('schemaUnmetTitle');
    const unreadable = callFrameFacts(entry.detail, messages);

    if (unreadable.length > 0) {
        return unreadable.join(' · ');
    }

    if (entry.detail.direction === 'in' && issue !== undefined) {
        const route = issue.path.replace(/^\//, '');
        const reason = say(issue.message, issue);

        return `${title} · ${route === '' ? reason : `${route}: ${reason}`}`;
    }

    if (entry.detail.schemaUnmet === true) {
        return title;
    }

    if (note !== undefined) {
        return `${messages('schemaUncheckedTitle')} · ${note}`;
    }

    return entry.detail.schemaUnchecked === true ? messages('schemaUncheckedTitle') : undefined;
}
