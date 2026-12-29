import { heroRequest } from './hero-request.mjs';

/** The picture a link to the site shows: the same window, at the shape a preview asks for. */
export const heroCard = { ...heroRequest, name: 'card', kind: 'card', size: [1200, 630] };
