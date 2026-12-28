/** A made-up company is a stem and a trade: plausible, and nobody's. */
export const COMPANY_STEMS: readonly string[] = `
    Nordwind Cobalto Lumen Brightwater Solara Vertex Kestrel Marisol Ironwood Bluepeak
    Alborada Quillon Harborline Evergreen Tessera Norvik Saffron Copperfield Meridian Lindero
    Altamira Sunfield Riverstone Koru Zephyr Ombra Fjordline Cedarbrook Arroyo Pinnacle
`
    .trim()
    .split(/\s+/u);

export const COMPANY_TRADES: readonly string[] = `
    Labs Systems Logistics Analytics Foods Studio Energy Health Digital Industries
    Partners Works Software Robotics Freight Media Capital Design
`
    .trim()
    .split(/\s+/u);

export const COMPANY_PAGES: readonly string[] = `
    about products pricing blog careers contact docs support
`
    .trim()
    .split(/\s+/u);
