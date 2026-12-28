import { drawCompany, type FakeCompany } from './dynamic-company.js';
import { drawPerson, type FakePerson } from './dynamic-person.js';
import { drawPlace, type FakePlace } from './dynamic-place.js';
import { madeOnce } from './made-once.js';

/** Who, where and for whom one send is about: each made only if a value of it is read. */
export type DynamicDraw = {
    company: () => FakeCompany;
    person: () => FakePerson;
    place: () => FakePlace;
};

export function createDraw(): DynamicDraw {
    const company = madeOnce(drawCompany);

    return { company, person: madeOnce(() => drawPerson(company())), place: madeOnce(drawPlace) };
}
