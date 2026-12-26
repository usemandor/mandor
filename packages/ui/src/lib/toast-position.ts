/** The corner of the window the notices stand in. The sides are physical. */
export type ToastPosition = 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';

/** A notice is swiped away toward the side it came from. */
export const SWIPE_OF_POSITION: Readonly<Record<ToastPosition, 'left' | 'right'>> = {
    'bottom-left': 'left',
    'bottom-right': 'right',
    'top-left': 'left',
    'top-right': 'right',
};
