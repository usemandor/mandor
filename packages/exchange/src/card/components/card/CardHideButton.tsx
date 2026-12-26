import { IconButton } from '@mandor/ui';
import type { MouseEvent } from 'react';

type CardHideButtonProps = {
    /** Which card it puts away: its button on the status line takes the keyboard. */
    card: string;
    label: string;
    onHide: () => void;
};

/** Puts a card away; the keyboard goes to the button that brings it back. */
export function CardHideButton({ card, label, onHide }: CardHideButtonProps) {
    function hide({ detail }: MouseEvent): void {
        onHide();

        // Pressed with a key, the focus would be left nowhere.
        if (detail === 0) {
            document
                .querySelector<HTMLElement>(`[data-part="card-status"][data-card="${card}"]`)
                ?.focus();
        }
    }

    return <IconButton icon="chevron-down" label={label} onClick={hide} />;
}
