/**
 * The built-in dynamic variables, named as Postman, Bruno and Insomnia write them (`$uuid` is
 * their `$guid`). This list rules: what computes them, what imports and exports them and what
 * suggests them all follow it, so none of them drifts.
 */
export const DYNAMIC_NAMES = [
    '$uuid',
    '$timestamp',
    '$isoTimestamp',
    '$randomInt',
    '$randomBoolean',
    '$randomHexColor',
    '$randomAlphaNumeric',
    '$randomPassword',
    '$randomFirstName',
    '$randomLastName',
    '$randomFullName',
    '$randomUserName',
    '$randomEmail',
    '$randomPhoneNumber',
    '$randomCity',
    '$randomStreetAddress',
    '$randomCountry',
    '$randomCountryCode',
    '$randomLatitude',
    '$randomLongitude',
    '$randomCompanyName',
    '$randomJobTitle',
    '$randomProductName',
    '$randomPrice',
    '$randomCurrencyCode',
    '$randomUrl',
    '$randomDomainName',
    '$randomIP',
    '$randomIPV6',
    '$randomUserAgent',
    '$randomDatePast',
    '$randomDateFuture',
    '$randomDateRecent',
    '$randomLoremWord',
    '$randomLoremSentence',
    '$randomLoremParagraph',
] as const;

/** Other names a built-in variable answers to, as other clients write it. Nothing suggests them. */
export const DYNAMIC_ALIASES = {
    $guid: '$uuid',
    $randomUUID: '$uuid',
} as const satisfies Record<string, (typeof DYNAMIC_NAMES)[number]>;

/** Every name a send computes: the built-in ones and their other names. */
export const BUILT_IN_NAMES: readonly string[] = [
    ...DYNAMIC_NAMES,
    ...Object.keys(DYNAMIC_ALIASES),
];

const BUILT_IN: ReadonlySet<string> = new Set(BUILT_IN_NAMES);

export function isDynamicName(name: string): boolean {
    return BUILT_IN.has(name);
}
