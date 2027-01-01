import type { ConnectionTransport } from '@mandor/schema';

import { DEFAULT_CONNECTION_SECTION } from './connection-section.js';

const SECTIONS = ['description', 'payload', 'schema'];

/** The section a transport has beside the ones every message has. */
export const OWN_SECTIONS: Partial<Record<ConnectionTransport, string>> = {
    mqtt: 'settings',
    stomp: 'settings',
};

/**
 * A window that last saw a resource on a section the strip no longer carries answers with the
 * one it is for.
 */
export function shownSectionOf(section: string, transport: ConnectionTransport): string {
    const known = SECTIONS.includes(section) || OWN_SECTIONS[transport] === section;

    return known ? section : DEFAULT_CONNECTION_SECTION;
}
