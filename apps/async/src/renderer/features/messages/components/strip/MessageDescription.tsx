import { DocDescription } from '@mandor/docs';
import { useMessages } from '@mandor/i18n';
import type { PropsWithChildren } from 'react';

type MessageDescriptionProps = PropsWithChildren<{
    onChange: (description: string) => void;
    resource: string;
    value: string;
}>;

/**
 * What this message is for, read and written where it is used. The model is keyed by the
 * resource and not by the panel, so the same item opened twice is one text and one undo. What is
 * written inside leads the rail of the doc.
 */
export function MessageDescription({
    children,
    onChange,
    resource,
    value,
}: MessageDescriptionProps) {
    const messages = useMessages('messages');

    return (
        <div className="h-full min-h-0 min-w-0" data-part="message-description">
            <DocDescription
                label={messages('descriptionEditor')}
                modelKey={`message-description-${resource}`}
                onChange={onChange}
                value={value}
            >
                {children}
            </DocDescription>
        </div>
    );
}
