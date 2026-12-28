import { describe, expect, it, vi } from 'vitest';

import { computeDynamicValues } from '../../src/dynamic/compute-dynamic-values.js';
import { DYNAMIC_NAMES } from '../../src/dynamic/dynamic-names.js';

const SENDS = Array.from({ length: 400 }, () => computeDynamicValues());

const DAY = 86_400_000;
const EXAMPLE = /^[a-z0-9-]+\.example\.(com|org|net)$/u;
const RESERVED_IPV4 = /^(192\.0\.2|198\.51\.100|203\.0\.113)\.([1-9]\d?|1\d\d|2[0-4]\d|25[0-4])$/u;

/** The ranges numbering plans keep for fiction: none of them rings anywhere. */
const FICTION_PHONES = [
    /^\+1\d{3}55501\d{2}$/u,
    /^\+44(20794600|16149600|12149600|11349600|13149600|11749600)\d{2}$/u,
    /^\+44(2079460|1614960|1214960|1134960|1314960|1174960)\d{3}$/u,
    /^\+33(19900|26191|35301|46571|53649)\d{4}$/u,
    /^\+49(3023125|6990009|4066969|2214710|8999998)\d{3}$/u,
    /^\+61[2378]5550\d{4}$/u,
    /^\+468465004\d{2}$/u,
];

/** How a name is written where only plain letters fit, as an email or a host. */
function plain(text: string): string {
    return text
        .normalize('NFD')
        .replaceAll(/\p{Mark}/gu, '')
        .toLowerCase()
        .replaceAll('ø', 'o')
        .replaceAll('æ', 'ae')
        .replaceAll('ß', 'ss')
        .replaceAll(/[^a-z0-9-]/gu, '');
}

function every(name: string): string[] {
    return SENDS.map((send) => send[name] ?? '');
}

describe('the fake values of one send', () => {
    it('answer every name with a value that fits a header, a URL and a JSON string', () => {
        for (const name of DYNAMIC_NAMES) {
            for (const value of every(name)) {
                expect(value, name).toMatch(/^[\x20-\x7E\xA0-\xFF]+$/u);
                expect(value, name).not.toMatch(/["\\]|\{\{/u);
            }
        }
    });

    it('give the same value each time one send asks for the same name', () => {
        for (const send of SENDS.slice(0, 50)) {
            for (const name of DYNAMIC_NAMES) {
                expect(send[name], name).toBe(send[name]);
            }
        }
    });

    it('name one person: the full name, the user name and the email agree', () => {
        for (const send of SENDS) {
            const local = `${plain(send['$randomFirstName'] ?? '')}.${plain(send['$randomLastName'] ?? '')}`;
            const [mailbox, host] = (send['$randomEmail'] ?? '').split('@');

            expect(send['$randomFullName']).toBe(
                [send['$randomFirstName'], send['$randomLastName']].join(' '),
            );
            expect(mailbox).toBe(local);
            expect(send['$randomUserName']).toMatch(new RegExp(`^${local}\\d{2}$`, 'u'));
            expect(host).toBe(send['$randomDomainName']);
        }
    });

    it('name one company: its domain and its URL are written from its name', () => {
        for (const send of SENDS) {
            const domain = send['$randomDomainName'] ?? '';
            const url = new URL(send['$randomUrl'] ?? '');

            expect(domain).toMatch(EXAMPLE);
            expect(domain.split('.')[0]).toBe(
                plain((send['$randomCompanyName'] ?? '').replaceAll(' ', '-')),
            );
            expect(url.protocol).toBe('https:');
            expect(url.host).toBe(domain);
        }
    });

    it('use only addresses and numbers that are reserved and reach nobody', () => {
        for (const send of SENDS) {
            const phone = send['$randomPhoneNumber'] ?? '';

            expect(send['$randomIP']).toMatch(RESERVED_IPV4);
            expect(send['$randomIPV6']).toMatch(/^2001:db8(:[1-9a-f][0-9a-f]{0,3}){6}$/u);
            expect(
                FICTION_PHONES.some((range) => range.test(phone)),
                phone,
            ).toBe(true);
        }
    });

    it('write numbers, flags and colours as a server reads them', () => {
        for (const send of SENDS) {
            expect(send['$randomPrice']).toMatch(/^[1-9]\d{0,2}\.\d{2}$/u);
            expect(send['$randomBoolean']).toMatch(/^(true|false)$/u);
            expect(send['$randomHexColor']).toMatch(/^#[0-9a-f]{6}$/u);
            expect(send['$randomAlphaNumeric']).toMatch(/^[a-z0-9]$/u);
            expect(send['$randomCurrencyCode']).toMatch(/^[A-Z]{3}$/u);
            expect(send['$randomCountryCode']).toMatch(/^[A-Z]{2}$/u);
            expect(Math.abs(Number(send['$randomLatitude']))).toBeLessThanOrEqual(90);
            expect(Math.abs(Number(send['$randomLongitude']))).toBeLessThanOrEqual(180);
        }
    });

    it('make a password of the usual demands that travels in a URL as written', () => {
        for (const password of every('$randomPassword')) {
            expect(password.length).toBeGreaterThanOrEqual(16);
            expect(password).toMatch(/[a-z]/u);
            expect(password).toMatch(/[A-Z]/u);
            expect(password).toMatch(/\d/u);
            expect(password).toMatch(/[!*_.-]/u);
            expect(encodeURIComponent(password)).toBe(password);
        }
    });

    it('date in ISO 8601, each on its side of now', () => {
        const before = Date.now();
        const send = computeDynamicValues();
        const dates = [
            send['$isoTimestamp'],
            send['$randomDatePast'],
            send['$randomDateFuture'],
            send['$randomDateRecent'],
        ].map((text) => [text, new Date(text ?? '')] as const);
        const [now, past, future, recent] = dates.map(([, date]) => date.getTime());

        for (const [text, date] of dates) {
            expect(date.toISOString()).toBe(text);
        }

        expect(now).toBeGreaterThanOrEqual(before);
        expect(past).toBeLessThan(before - 7 * DAY);
        expect(future).toBeGreaterThan(before + DAY / 2);
        expect(recent).toBeLessThanOrEqual(Date.now());
        expect(recent).toBeGreaterThanOrEqual(before - 3 * DAY);
    });

    it('write sentences and paragraphs that read as text', () => {
        for (const send of SENDS) {
            expect(send['$randomLoremWord']).toMatch(/^[a-z]+$/u);
            expect(send['$randomLoremSentence']).toMatch(/^[A-Z][^.]+\.$/u);
            expect(
                (send['$randomLoremParagraph'] ?? '').match(/\./gu)?.length,
            ).toBeGreaterThanOrEqual(3);
        }
    });

    it('seldom repeat from one send to another', () => {
        const spread = [
            '$randomEmail',
            '$randomFullName',
            '$randomPassword',
            '$randomIPV6',
            '$uuid',
        ];

        for (const name of spread) {
            expect(new Set(every(name)).size, name).toBeGreaterThan(SENDS.length * 0.9);
        }

        expect(new Set(every('$randomCity')).size).toBeGreaterThan(40);
    });
});

describe('the cost of the fake values', () => {
    it('draws nothing until a name is read, and then only what that name needs', () => {
        const numbers = vi.spyOn(globalThis.crypto, 'getRandomValues');
        const uuids = vi.spyOn(globalThis.crypto, 'randomUUID');
        const send = computeDynamicValues();

        expect(numbers).not.toHaveBeenCalled();
        expect(uuids).not.toHaveBeenCalled();
        expect(send['$uuid']).toBe(send['$uuid']);
        expect(uuids).toHaveBeenCalledOnce();
        expect(numbers).not.toHaveBeenCalled();
        vi.restoreAllMocks();
    });
});
