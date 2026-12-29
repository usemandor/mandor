/** The room a list needs under its trigger to show a good run of lines, in pixels. */
const LIST_ROOM = 320;

/**
 * Scrolls a field to the top of what holds it when a list opened under it would not fit, so the
 * list opens downwards and leaves in view what the field shows above its trigger.
 */
export function makeRoomBelow(field: HTMLElement | null): void {
    if (field !== null && window.innerHeight - field.getBoundingClientRect().bottom < LIST_ROOM) {
        field.scrollIntoView({ block: 'start' });
    }
}
