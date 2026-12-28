import { useMessages } from '@mandor/i18n';
import { Badge } from '@mandor/ui';
import { useEffect, useRef, type PropsWithChildren, type Ref } from 'react';

import type { HoverGrace } from '../../hooks/useHoverGrace.js';
import { pathToneOf, pathValueOf, type PathField } from '../../lib/path-field.js';
import { MissingNotice } from './MissingNotice.js';
import { TokenPopover } from './TokenPopover.js';

type PathParamPopoverProps = PropsWithChildren<{
    hover: HoverGrace;
    name: string;
    /** The panel was left from the keyboard: the field takes the focus back. */
    onLeave: () => void;
    path: PathField;
}>;

/**
 * The popover of one path param, laid out as the one of a variable: the field of its value, or
 * that its row is off and the button that switches it on, and under either what kind it is.
 */
export function PathParamPopover({ children, hover, name, onLeave, path }: PathParamPopoverProps) {
    const messages = useMessages('environment');
    const valueBox = useRef<HTMLDivElement>(null);
    // Set by the button, spent by the field the row turns into.
    const awaitedRef = useRef(false);
    const missing = pathToneOf(path.rows, name) === 'missing';

    useEffect(() => {
        if (!missing && awaitedRef.current) {
            awaitedRef.current = false;
            valueBox.current?.querySelector<HTMLElement>('[role="textbox"]')?.focus();
        }
    }, [missing]);

    return (
        <TokenPopover hover={hover} label={messages('pathPopover', { name })} onLeave={onLeave}>
            <div className="flex flex-col gap-gap-control" data-part="path-param-popover">
                <RowNotice
                    missing={missing}
                    name={name}
                    onAsked={() => {
                        awaitedRef.current = true;
                    }}
                    path={path}
                />
                <ValueBox missing={missing} ref={valueBox}>
                    {children}
                </ValueBox>
                <Badge className="self-start">{messages('pathParam')}</Badge>
            </div>
        </TokenPopover>
    );
}

/** What a popover says of a name whose row is off, and the button that switches it on. */
function RowNotice({
    missing,
    name,
    onAsked,
    path,
}: {
    missing: boolean;
    name: string;
    onAsked: () => void;
    path: PathField;
}) {
    const messages = useMessages('environment');

    if (!missing) {
        return null;
    }

    return (
        <MissingNotice
            action={messages('pathRowOn')}
            onAction={() => {
                onAsked();
                path.onValueChange(name, pathValueOf(path.rows, name));
            }}
            text={messages('pathRowOff')}
        />
    );
}

/** The field of the value, while the row is on. */
function ValueBox({
    children,
    missing,
    ref,
}: PropsWithChildren<{ missing: boolean; ref: Ref<HTMLDivElement> }>) {
    if (missing) {
        return null;
    }

    return <div ref={ref}>{children}</div>;
}
