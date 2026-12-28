import { COMPANY_PAGES, COMPANY_STEMS, COMPANY_TRADES } from './data/company-names.js';
import { plainSlug } from './plain-slug.js';
import { pickOne } from './random-below.js';

/** A company and where it lives on the web, under a domain reserved for examples. */
export type FakeCompany = { name: string; domain: string; url: string };

const RESERVED = ['example.com', 'example.org', 'example.net'];

export function drawCompany(): FakeCompany {
    const name = `${pickOne(COMPANY_STEMS)} ${pickOne(COMPANY_TRADES)}`;
    const domain = `${plainSlug(name)}.${pickOne(RESERVED)}`;

    return { name, domain, url: `https://${domain}/${pickOne(COMPANY_PAGES)}` };
}
