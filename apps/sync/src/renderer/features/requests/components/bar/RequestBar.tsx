import { AddressField, type PathField } from '@mandor/env';
import { useMessages } from '@mandor/i18n';
import { CloseIcon, SendIcon } from '@mandor/icons';
import type { Environment, GraphqlBlock, Variable } from '@mandor/schema';
import { AddressBar, Button, type PasteAround } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { RequestRunName } from './RequestRunName.js';

type RequestBarProps = {
    environment: Environment | undefined;
    onCancel: () => void;
    /** Sees a paste into the url before it lands; `true` means it took the text. */
    onPasteText: (text: string, around: PasteAround) => boolean;
    onSend: () => void;
    /** Sees a step back in the url before the field takes it; `true` means it was taken. */
    onUndo: () => boolean;
    onUrl: (url: string) => void;
    /** The variables the url names and nobody declared, handed over to be declared. */
    onVariablesChange: (variables: readonly Variable[]) => void;
    /** What a GraphQL request sends: it says beside the send which of its operations runs. */
    operation?: GraphqlBlock | undefined;
    /** The path of the request: the url paints and opens the names it fills. */
    path?: PathField | undefined;
    /** The request the bar is of: what is read of its text is read at once for another one. */
    resource: string;
    /** A send is in flight: the button that sent is the one that cuts it. */
    sending: boolean;
    url: string;
};

/**
 * The line of the request: what it says it is and where it goes, fused into one address bar, and
 * the button that sends it beside it, as tall as the address. What it says it is stands first,
 * as its kind writes it. A GraphQL request names the operation that runs before the button. What
 * is done with the request as a whole lives on the row of its trail above.
 */
export function RequestBar({
    children,
    environment,
    onCancel,
    onPasteText,
    onSend,
    onUndo,
    onUrl,
    onVariablesChange,
    operation,
    path,
    resource,
    sending,
    url,
}: PropsWithChildren<RequestBarProps>) {
    const labels = useMessages('requests');

    return (
        <div
            className="flex shrink-0 items-center gap-gap-control pt-0.5 pe-2.5 pb-1.5 ps-pad-panel"
            data-part="request-bar"
        >
            <AddressBar className="flex-1">
                {children}
                <AddressField
                    environment={environment}
                    label={labels('url')}
                    onChange={onUrl}
                    onPasteText={onPasteText}
                    onUndo={onUndo}
                    onVariablesChange={onVariablesChange}
                    path={path}
                    value={url}
                />
            </AddressBar>
            <RequestRunName operation={operation} owner={resource} />
            <SendButton onCancel={onCancel} onSend={onSend} sending={sending} />
        </div>
    );
}

export function SendButton({
    onCancel,
    onSend,
    sending,
}: Pick<RequestBarProps, 'onCancel' | 'onSend' | 'sending'>) {
    const labels = useMessages('requests');

    if (sending) {
        return (
            <Button onClick={onCancel} size="lg" variant="secondary">
                <CloseIcon size="sm" />
                {labels('abort')}
            </Button>
        );
    }

    return (
        <Button onClick={onSend} size="lg" variant="primary">
            <SendIcon size="sm" />
            {labels('send')}
        </Button>
    );
}
