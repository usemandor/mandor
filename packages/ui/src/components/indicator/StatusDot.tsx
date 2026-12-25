import type { ComponentProps } from 'react';

import { cn } from '../../lib/cn.js';
import { Tooltip } from '../tooltip/Tooltip.js';

type StatusDotProps = {
    className?: string | undefined;
    /** Left out where a word beside the dot already says the state: it would be read twice. */
    label?: string | undefined;
    state: 'connected' | 'connecting' | 'disconnected' | 'error' | 'warning';
};

const STATE_CLASSES = {
    connected: 'border-solid-success bg-solid-success',
    connecting: 'animate-pulse motion-reduce:animate-none border-solid-warning bg-solid-warning',
    disconnected: 'border-border-hover bg-transparent',
    error: 'border-solid-error bg-solid-error',
    warning: 'border-solid-warning bg-solid-warning',
} as const;

/**
 * Adds shape and an accessible label to live connection state.
 *
 * The label travels to the tooltip of the window, never to a native `title`: the browser would
 * put a second globe up a second later, beside ours and in another shape. The state is never
 * colour alone — a dot with no word beside it keeps its shape and its label wherever it lands.
 */
export function StatusDot({ className, label, state }: StatusDotProps) {
    if (label === undefined) {
        return <Dot aria-hidden="true" className={className} state={state} />;
    }

    return (
        <Tooltip content={label}>
            <Dot aria-label={label} className={className} role="img" state={state} />
        </Tooltip>
    );
}

type DotProps = ComponentProps<'span'> & Pick<StatusDotProps, 'state'>;

function Dot({ className, state, ...rest }: DotProps) {
    return (
        <span
            {...rest}
            className={cn(
                'inline-block size-2 shrink-0 rounded-full border',
                STATE_CLASSES[state],
                className,
            )}
            data-part="status-dot"
            data-state={state}
        />
    );
}
