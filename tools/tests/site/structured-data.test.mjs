import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SITE_URL } from '../../site/build-site.mjs';
import { structuredDataOf } from '../../site/structured-data.mjs';

import { CODES, pagesOf, WORDS } from './support/built-site.mjs';
import { addressOf, buildForSearch, factsOf, pageIn } from './support/search-site.mjs';

const APPS = [
    { key: 'request', name: 'Mandor Request' },
    { key: 'realtime', name: 'Mandor Realtime' },
];

const OPEN = '<script type="application/ld+json">';
const CLOSE = '</script>';

/** The data of the home page in a language, parsed from the one script its head carries. */
async function homeOf(outDir, code) {
    const page = pageIn(code, 'index.html');
    const { scripts: all, ids } = await factsOf(outDir, page);
    const scripts = all.filter(({ type }) => type !== null);

    expect(scripts, page).toHaveLength(1);
    expect(scripts[0].type, page).toBe('application/ld+json');
    expect(scripts[0].text, page).not.toContain('<');

    const data = JSON.parse(scripts[0].text);

    return {
        ids,
        address: addressOf(SITE_URL, page),
        context: data['@context'],
        graph: data['@graph'],
        ...Object.groupBy(data['@graph'], (node) => node['@type']),
    };
}

/** The width and the height of a PNG file, from the header every one begins with. */
async function sizeOfPng(path) {
    const bytes = await readFile(path);

    expect(bytes.subarray(1, 4).toString(), path).toBe('PNG');

    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe('the structured data of the home page', () => {
    let outDir = '';

    beforeAll(async () => {
        outDir = await buildForSearch();
    });

    afterAll(async () => {
        await rm(outDir, { recursive: true, maxRetries: 10, force: true });
    });

    it('is a script of JSON in each language with the organization, the site and both apps', async () => {
        for (const code of CODES) {
            const { context, graph } = await homeOf(outDir, code);

            expect(context, code).toBe('https://schema.org');
            expect(graph.map((node) => node['@type']).sort(), code).toEqual([
                'Organization',
                'SoftwareApplication',
                'SoftwareApplication',
                'WebSite',
            ]);
        }
    });

    it('names the organization with a square logo the site serves', async () => {
        for (const code of CODES) {
            const {
                Organization: [organization],
            } = await homeOf(outDir, code);

            expect(organization.name, code).toBe('Mandor');
            expect(organization.url, code).toBe(SITE_URL);
            expect(organization.logo, code).toBe(`${SITE_URL}brand/mandor.png`);

            const { width, height } = await sizeOfPng(
                join(outDir, organization.logo.slice(SITE_URL.length)),
            );

            expect(width, code).toBe(height);
            expect(width, code).toBeGreaterThanOrEqual(112);
        }
    });

    it('offers each app free, under the AGPL, with its section and the downloads of the page', async () => {
        for (const code of CODES) {
            const { SoftwareApplication: applications, address, ids } = await homeOf(outDir, code);

            for (const { key, name } of APPS) {
                const application = applications.find((node) => node.name === name);

                expect(application, `${code} ${name}`).toBeDefined();
                expect(application.applicationCategory, name).toBe('DeveloperApplication');
                expect(application.operatingSystem, name).toBe('Windows, macOS, Linux');
                expect(application.offers.price, name).toBe(0);
                expect(application.license, name).toBe(
                    'https://spdx.org/licenses/AGPL-3.0-only.html',
                );
                expect(application.url, name).toBe(`${address}#${key}`);
                expect(application.downloadUrl, name).toBe(`${address}#download`);
                expect(ids, name).toContain(key);
                expect(ids, name).toContain('download');
                expect(application.image.startsWith(SITE_URL), name).toBe(true);
                await sizeOfPng(join(outDir, application.image.slice(SITE_URL.length)));
            }
        }
    });

    it('is written in the language of the page', async () => {
        const descriptions = [];

        for (const code of CODES) {
            const {
                Organization: [organization],
                SoftwareApplication: applications,
                WebSite: [site],
            } = await homeOf(outDir, code);

            expect(site.inLanguage, code).toBe(code);
            expect(organization.description, code).toBe(WORDS[code].footer.statement);

            for (const { key, name } of APPS) {
                const { description } = applications.find((node) => node.name === name);

                expect(description, `${code} ${name}`).toBe(WORDS[code].seo[key]);
                descriptions.push(description);
            }
        }

        expect(new Set(descriptions).size).toBe(descriptions.length);
    });

    it('is carried by no other page', async () => {
        const pages = await pagesOf(outDir);
        const others = pages.filter((page) => !page.endsWith('index.html'));

        expect(others.length).toBeGreaterThan(20);

        for (const page of others) {
            const { scripts } = await factsOf(outDir, page);

            expect(
                scripts.filter(({ type }) => type !== null),
                page,
            ).toEqual([]);
        }
    });
});

describe('the script of structured data', () => {
    const words = {
        footer: { statement: '</script><img src=x onerror=alert(1)>' },
        seo: { request: '<!-- request -->', realtime: 'Fish & chips <b>' },
    };
    const page = { slug: 'index', siteUrl: SITE_URL, address: SITE_URL, code: 'en', words };

    it('cannot be closed or opened by the text it carries, which it gives back as it was', () => {
        const script = structuredDataOf(page);

        expect(script.startsWith(OPEN)).toBe(true);
        expect(script.endsWith(CLOSE)).toBe(true);

        const body = script.slice(OPEN.length, script.length - CLOSE.length);
        const [organization, , request, realtime] = JSON.parse(body)['@graph'];

        expect(body).not.toContain('<');
        expect(organization.description).toBe(words.footer.statement);
        expect(request.description).toBe(words.seo.request);
        expect(realtime.description).toBe(words.seo.realtime);
    });

    it('is nothing for a page that has no data', () => {
        expect(structuredDataOf({ ...page, slug: 'docs' })).toBe('');
    });
});
