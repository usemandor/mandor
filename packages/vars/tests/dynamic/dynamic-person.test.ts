import { describe, expect, it } from 'vitest';

import { drawPerson } from '../../src/dynamic/dynamic-person.js';
import { plainSlug } from '../../src/dynamic/plain-slug.js';

describe('a made-up person', () => {
    it('has a mail address of their own name at the company they work at', () => {
        const employer = { name: 'Acme Labs', domain: 'acme-labs.example.org', url: '' };
        const person = drawPerson(employer);
        const mailbox = `${plainSlug(person.firstName)}.${plainSlug(person.lastName)}`;

        expect(person.email).toBe(`${mailbox}@acme-labs.example.org`);
        expect(person.userName).toMatch(new RegExp(`^${mailbox}[1-9]\\d$`, 'u'));
        expect(person.fullName).toBe(`${person.firstName} ${person.lastName}`);
    });
});
