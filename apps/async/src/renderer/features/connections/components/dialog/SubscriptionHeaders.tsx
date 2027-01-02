import { useMessages } from '@mandor/i18n';
import type { RequestLine } from '@mandor/schema';
import { IconButton, Popover, PopoverPanel, PopoverTrigger } from '@mandor/ui';

import { UserProperties } from '../../../../editor/UserProperties.js';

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
                <div className="min-w-0" data-part="subscription-headers">
                    <UserProperties
                        onChange={onChange}
                        properties={headers}
                        title={messages('sectionHeaders')}
                    />
                </div>
            </PopoverPanel>
        </Popover>
    );
}
