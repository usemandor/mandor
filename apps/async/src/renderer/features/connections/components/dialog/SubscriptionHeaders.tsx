import { useMessages } from '@mandor/i18n';
import type { RequestLine } from '@mandor/schema';
import { IconButton, Popover, PopoverPanel, PopoverTrigger } from '@mandor/ui';

import { UserProperties } from '../../../../editor/UserProperties.js';
import { useHeaderDraft } from '../../hooks/useHeaderDraft.js';

type SubscriptionHeadersProps = {
    headers: readonly RequestLine[] | undefined;
    onChange: (headers: RequestLine[]) => void;
};

/** The headers a STOMP subscription asks with, behind one button of the row: most have none. */
export function SubscriptionHeaders({ headers, onChange }: SubscriptionHeadersProps) {
    const messages = useMessages('connections');

    return (
        <Popover>
            <PopoverTrigger>
                <IconButton icon="sliders" label={messages('sectionHeaders')} size="sm" />
            </PopoverTrigger>
            <PopoverPanel align="end" label={messages('sectionHeaders')} shape="fields">
                <HeadersDraft headers={headers} onChange={onChange} />
            </PopoverPanel>
        </Popover>
    );
}

/** What the open panel holds; it leaves with the panel, which is when it is saved. */
function HeadersDraft({ headers, onChange }: SubscriptionHeadersProps) {
    const messages = useMessages('connections');
    const [draft, setDraft] = useHeaderDraft(headers, onChange);

    return (
        <div className="min-w-0" data-part="subscription-headers">
            <UserProperties
                onChange={setDraft}
                properties={draft}
                title={messages('sectionHeaders')}
            />
        </div>
    );
}
