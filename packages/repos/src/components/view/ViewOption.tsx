import { Button } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

type ViewOptionProps = PropsWithChildren<{ pressed: boolean; onPress: () => void }>;

/** One way of looking, among those of a switch. */
export function ViewOption({ children, pressed, onPress }: ViewOptionProps) {
    return (
        <Button
            aria-pressed={pressed}
            onClick={onPress}
            size="sm"
            variant={pressed ? 'secondary' : 'ghost'}
        >
            {children}
        </Button>
    );
}
