import { wheelZooms, zoomTextBy } from './text-zoom.js';

/**
 * The travel of the wheel that makes a step. A notch of a mouse is several times this; a pinch on a
 * trackpad arrives as dozens of small turns, and this much of them is the fingers opening a tenth.
 */
const STEP_TRAVEL = 10;

/** The zoom key held alone: the control key, or the command key of a Mac. */
function zooming(event: WheelEvent): boolean {
    return (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
}

/**
 * Lets the reader resize the text read under an element, while the wheel is allowed to. Turned
 * with the zoom key held, it moves the text a step for each notch, larger away from the reader,
 * and no more than one for each turn heard; smaller turns add up until they travel a step. It is
 * heard before anything inside the element, so the editor under the pointer does not scroll. The
 * keys of the zoom are the window's: main hears them before the page does.
 */
export function listenForTextZoom(element: HTMLElement): () => void {
    // What the small turns have travelled towards the next step; turning back starts it over.
    let travel = 0;

    const onWheel = (event: WheelEvent): void => {
        if (!wheelZooms() || !zooming(event) || event.deltaY === 0) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
        travel = travel * event.deltaY > 0 ? travel + event.deltaY : event.deltaY;

        if (Math.abs(travel) >= STEP_TRAVEL) {
            zoomTextBy(travel < 0 ? 1 : -1);
            travel = 0;
        }
    };

    element.addEventListener('wheel', onWheel, { capture: true, passive: false });

    return () => {
        element.removeEventListener('wheel', onWheel, { capture: true });
    };
}
