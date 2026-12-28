import type { City, Country } from './data/country.js';
import { AMERICAS } from './data/places-americas.js';
import { ELSEWHERE } from './data/places-elsewhere.js';
import { EUROPE } from './data/places-europe.js';
import { pickOne, randomBelow, randomDigits } from './random-below.js';

export type FakePlace = {
    city: string;
    country: string;
    countryCode: string;
    currencyCode: string;
    streetAddress: string;
    latitude: string;
    longitude: string;
    phoneNumber: string;
};

type Spot = { country: Country; city: City };

const SPOTS: readonly Spot[] = [...EUROPE, ...AMERICAS, ...ELSEWHERE].flatMap((country) =>
    country.cities.map((city) => ({ country, city })),
);

/** For a place whose numbering plan keeps no range for fiction: the North American one. */
const ANYWHERE_PHONES = ['+120255501##', '+121255501##', '+141555501##'];

/** A point of the city, within a couple of kilometres of its centre. */
function near(degrees: number): string {
    return (degrees + (randomBelow(401) - 200) / 10_000).toFixed(4);
}

function streetAddressOf(country: Country): string {
    return country.address
        .replace('{number}', String(1 + randomBelow(199)))
        .replace('{street}', pickOne(country.streets));
}

export function drawPlace(): FakePlace {
    const { country, city } = pickOne(SPOTS);
    const [name, latitude, longitude, phone] = city;

    return {
        city: name,
        country: country.name,
        countryCode: country.code,
        currencyCode: country.currency,
        streetAddress: streetAddressOf(country),
        latitude: near(latitude),
        longitude: near(longitude),
        phoneNumber: randomDigits(phone ?? pickOne(ANYWHERE_PHONES)),
    };
}
