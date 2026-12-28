import { JOB_TITLES } from './data/job-titles.js';
import { PRODUCT_NAMES } from './data/product-names.js';
import { USER_AGENTS } from './data/user-agents.js';
import {
    dynamicAlphaNumeric,
    dynamicBoolean,
    dynamicHexColor,
    dynamicPrice,
} from './dynamic-basics.js';
import { dynamicDateFuture, dynamicDatePast, dynamicDateRecent } from './dynamic-dates.js';
import type { DynamicDraw } from './dynamic-draw.js';
import type { DYNAMIC_NAMES } from './dynamic-names.js';
import { dynamicIp, dynamicIpv6 } from './dynamic-network.js';
import { dynamicPassword } from './dynamic-password.js';
import { dynamicRandomInt } from './dynamic-random-int.js';
import { dynamicLoremParagraph, dynamicLoremSentence, dynamicLoremWord } from './dynamic-text.js';
import { dynamicIsoTimestamp, dynamicTimestamp } from './dynamic-timestamp.js';
import { dynamicUuid } from './dynamic-uuid.js';
import { pickOne } from './random-below.js';

type DynamicName = (typeof DYNAMIC_NAMES)[number];

/** How each name of the list is made, out of the draw its send shares. */
export const DYNAMIC_GENERATORS: Readonly<Record<DynamicName, (draw: DynamicDraw) => string>> = {
    $uuid: dynamicUuid,
    $timestamp: dynamicTimestamp,
    $isoTimestamp: dynamicIsoTimestamp,
    $randomInt: dynamicRandomInt,
    $randomBoolean: dynamicBoolean,
    $randomHexColor: dynamicHexColor,
    $randomAlphaNumeric: dynamicAlphaNumeric,
    $randomPassword: dynamicPassword,
    $randomFirstName: (draw) => draw.person().firstName,
    $randomLastName: (draw) => draw.person().lastName,
    $randomFullName: (draw) => draw.person().fullName,
    $randomUserName: (draw) => draw.person().userName,
    $randomEmail: (draw) => draw.person().email,
    $randomPhoneNumber: (draw) => draw.place().phoneNumber,
    $randomCity: (draw) => draw.place().city,
    $randomStreetAddress: (draw) => draw.place().streetAddress,
    $randomCountry: (draw) => draw.place().country,
    $randomCountryCode: (draw) => draw.place().countryCode,
    $randomLatitude: (draw) => draw.place().latitude,
    $randomLongitude: (draw) => draw.place().longitude,
    $randomCompanyName: (draw) => draw.company().name,
    $randomJobTitle: () => pickOne(JOB_TITLES),
    $randomProductName: () => pickOne(PRODUCT_NAMES),
    $randomPrice: dynamicPrice,
    $randomCurrencyCode: (draw) => draw.place().currencyCode,
    $randomUrl: (draw) => draw.company().url,
    $randomDomainName: (draw) => draw.company().domain,
    $randomIP: dynamicIp,
    $randomIPV6: dynamicIpv6,
    $randomUserAgent: () => pickOne(USER_AGENTS),
    $randomDatePast: dynamicDatePast,
    $randomDateFuture: dynamicDateFuture,
    $randomDateRecent: dynamicDateRecent,
    $randomLoremWord: dynamicLoremWord,
    $randomLoremSentence: dynamicLoremSentence,
    $randomLoremParagraph: dynamicLoremParagraph,
};
