import { describe, expect, it } from 'vitest';

import {
    COMPANY_PAGES,
    COMPANY_STEMS,
    COMPANY_TRADES,
} from '../../src/dynamic/data/company-names.js';
import type { Country } from '../../src/dynamic/data/country.js';
import { JOB_TITLES } from '../../src/dynamic/data/job-titles.js';
import { SENTENCES, WORDS } from '../../src/dynamic/data/lorem.js';
import { FIRST_NAMES, LAST_NAMES } from '../../src/dynamic/data/person-names.js';
import { AMERICAS } from '../../src/dynamic/data/places-americas.js';
import { ELSEWHERE } from '../../src/dynamic/data/places-elsewhere.js';
import { EUROPE } from '../../src/dynamic/data/places-europe.js';
import { PRODUCT_NAMES } from '../../src/dynamic/data/product-names.js';
import { USER_AGENTS } from '../../src/dynamic/data/user-agents.js';
import { plainSlug } from '../../src/dynamic/plain-slug.js';

const COUNTRIES: readonly Country[] = [...EUROPE, ...AMERICAS, ...ELSEWHERE];

/** Printable Latin-1 with no quote nor backslash: what a header, a URL and JSON all take. */
const SAFE = /^(?!.*["\\])[\x20-\x7E\xA0-\xFF]+$/u;

describe('the lists the fake values are picked from', () => {
    it('hold only entries that fit everywhere a variable goes, none twice', () => {
        const lists = [
            FIRST_NAMES,
            LAST_NAMES,
            COMPANY_STEMS,
            COMPANY_TRADES,
            COMPANY_PAGES,
            JOB_TITLES,
            PRODUCT_NAMES,
            SENTENCES,
            WORDS,
            USER_AGENTS,
        ];

        for (const list of lists) {
            expect(new Set(list).size).toBe(list.length);

            for (const entry of list) {
                expect(entry).toMatch(SAFE);
                expect(entry).toBe(entry.trim());
            }
        }
    });

    it('write every name of a person and of a company so that it can head an email', () => {
        for (const name of [...FIRST_NAMES, ...LAST_NAMES, ...COMPANY_STEMS, ...COMPANY_TRADES]) {
            expect(plainSlug(name), name).toMatch(/^[a-z]{2,}$/u);
        }
    });

    it('place every city in a country, with coordinates that exist', () => {
        const cities = COUNTRIES.flatMap((country) => country.cities);

        expect(cities.length).toBeGreaterThan(70);
        expect(new Set(cities.map(([name]) => name)).size).toBe(cities.length);

        for (const [name, latitude, longitude, phone] of cities) {
            expect(name).toMatch(SAFE);
            expect(Math.abs(latitude)).toBeLessThan(90);
            expect(Math.abs(longitude)).toBeLessThan(180);
            expect(phone ?? '+1#').toMatch(/^\+\d+#+$/u);
        }
    });

    it('give every country its codes and a way to write an address', () => {
        for (const country of COUNTRIES) {
            expect(country.code).toMatch(/^[A-Z]{2}$/u);
            expect(country.currency).toMatch(/^[A-Z]{3}$/u);
            expect(country.address).toContain('{number}');
            expect(country.address).toContain('{street}');
            expect(country.streets.length).toBeGreaterThan(2);
        }

        expect(new Set(COUNTRIES.map((country) => country.code)).size).toBe(COUNTRIES.length);
    });
});
