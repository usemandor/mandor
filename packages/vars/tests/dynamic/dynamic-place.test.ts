import { describe, expect, it } from 'vitest';

import { AMERICAS } from '../../src/dynamic/data/places-americas.js';
import { ELSEWHERE } from '../../src/dynamic/data/places-elsewhere.js';
import { EUROPE } from '../../src/dynamic/data/places-europe.js';
import { drawPlace } from '../../src/dynamic/dynamic-place.js';

const COUNTRIES = [...EUROPE, ...AMERICAS, ...ELSEWHERE];

describe('a made-up place', () => {
    it('keeps city, country, codes, coordinates, street and phone of one and the same spot', () => {
        for (const place of Array.from({ length: 500 }, () => drawPlace())) {
            const country = COUNTRIES.find((each) => each.name === place.country);
            const city = country?.cities.find(([name]) => name === place.city);
            const [, latitude = 999, longitude = 999, phone] = city ?? [];
            const range = (phone ?? '+1##########').replaceAll('+', '\\+').replaceAll('#', '\\d');

            expect(place.countryCode).toBe(country?.code);
            expect(place.currencyCode).toBe(country?.currency);
            expect(Math.abs(Number(place.latitude) - latitude)).toBeLessThan(0.03);
            expect(Math.abs(Number(place.longitude) - longitude)).toBeLessThan(0.03);
            expect(country?.streets.some((street) => place.streetAddress.includes(street))).toBe(
                true,
            );
            expect(place.streetAddress).toMatch(/\d/u);
            expect(place.phoneNumber).toMatch(new RegExp(`^${range}$`, 'u'));
        }
    });
});
