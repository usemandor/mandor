/** Text that reads as text, in place of the Latin of a lorem ipsum. */
export const SENTENCES: readonly string[] = [
    'The order was shipped from the central warehouse on Tuesday morning.',
    'Our team reviews every request before it reaches production.',
    'Customers can change their delivery address up to one day in advance.',
    'The new dashboard shows sales by region and by month.',
    'Please confirm the meeting time so we can book a room.',
    'The invoice includes taxes and a small handling fee.',
    'We found the issue while testing the checkout flow on a slow network.',
    'Each account keeps its own history of changes and approvals.',
    'The report is generated overnight and sent to the managers.',
    'Stock levels are updated as soon as a parcel leaves the building.',
    'She added a short note explaining why the price had changed.',
    'The service stays available while the database is being upgraded.',
    'Members receive early access to seasonal offers and events.',
    'A technician will visit the site between nine and eleven.',
    'The survey takes about three minutes and is completely optional.',
    'Refunds are processed within five working days of the return.',
    'He saved the draft and asked a colleague to read it over lunch.',
    'The library opens late on Thursdays during the exam season.',
    'Support answers most questions on the same day they arrive.',
    'The garden project grew into a weekly market for local producers.',
    'Every shipment carries a label with its batch and origin.',
    'The app remembers your filters the next time you open it.',
    'Rain delayed the delivery, so the client received a discount.',
    'They moved the release to Monday to leave time for one more check.',
];

export const WORDS: readonly string[] = `
    account archive balance bridge budget catalog channel contract delivery draft
    engine estimate garden harbor invoice journal ledger library market meadow
    network notice office orchard package payment profile project receipt record
    report request season service signal station summary ticket update window
`
    .trim()
    .split(/\s+/u);
