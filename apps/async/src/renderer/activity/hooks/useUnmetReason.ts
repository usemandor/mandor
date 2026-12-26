import { useEditorIssueMessage, useMessages } from '@mandor/i18n';

import type { ConnectionMessageEntry } from '../activity-entry.js';
import { useInboundVerdict } from './useInboundVerdict.js';

/**
 * Why a frame did not meet the schema its item promised, or nothing when it did: the seal main
 * stamped on the frame that left, or the first refusal of the one that arrived.
 */
export function useUnmetReason(entry: ConnectionMessageEntry): string | undefined {
    const messages = useMessages('connections');
    const say = useEditorIssueMessage();
    const inbound = useInboundVerdict(entry);
    const [issue] = inbound;
    const title = messages('schemaUnmetTitle');

    if (entry.detail.direction === 'in' && issue !== undefined) {
        const route = issue.path.replace(/^\//, '');
        const reason = say(issue.message, issue);

        return `${title} · ${route === '' ? reason : `${route}: ${reason}`}`;
    }

    return entry.detail.schemaUnmet === true ? title : undefined;
}
