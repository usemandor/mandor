import { FIRST_NAMES, LAST_NAMES } from './data/person-names.js';
import type { FakeCompany } from './dynamic-company.js';
import { plainSlug } from './plain-slug.js';
import { pickOne, randomBelow } from './random-below.js';

export type FakePerson = {
    firstName: string;
    lastName: string;
    fullName: string;
    userName: string;
    email: string;
};

/** Someone who works at the company: the address of the mail is the company's domain. */
export function drawPerson(employer: FakeCompany): FakePerson {
    const firstName = pickOne(FIRST_NAMES);
    const lastName = pickOne(LAST_NAMES);
    const mailbox = `${plainSlug(firstName)}.${plainSlug(lastName)}`;

    return {
        firstName,
        lastName,
        fullName: `${firstName} ${lastName}`,
        userName: `${mailbox}${String(10 + randomBelow(90))}`,
        email: `${mailbox}@${employer.domain}`,
    };
}
