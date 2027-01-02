import type { ConnectionTransport } from '@mandor/schema';

import { DEFAULT_CONNECTION_SECTION } from './connection-section.js';

const SECTIONS = ['description', 'payload', 'schema'];

/** The section of what travels beside the payload. */
const BESIDE_SECTION = 'settings';

/** What the transports whose messages carry something beside the payload call it; the rest have none. */
export const BESIDE_LABELS: Partial<
    Record<ConnectionTransport, 'publishSettings' | 'sectionHeaders'>
> = {
    mqtt: 'publishSettings',
    stomp: 'sectionHeaders',
};

/**
 * A window that last saw a resource on a section the strip no longer carries answers with the
 * one it is for.
 */
export function shownSectionOf(section: string, transport: ConnectionTransport): string {
    const beside = section === BESIDE_SECTION && BESIDE_LABELS[transport] !== undefined;
    const known = SECTIONS.includes(section) || beside;

    return known ? section : DEFAULT_CONNECTION_SECTION;
}
