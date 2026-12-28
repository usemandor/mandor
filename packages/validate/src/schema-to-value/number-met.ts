/**
 * The window the engine draws a number in where a schema sets no bound of its own. A bound that
 * stands outside it gets a window of the same width beside it.
 */
const WINDOW = 1000;

/** The part of a number that is float noise, not a value. */
const NOISE = 1e-12;

/** What says the value as written, not drawn: it comes out as the schema holds it. */
const WRITTEN = ['const', 'enum', 'default', 'examples', 'example'] as const;

/** One end of the numbers a schema takes; `open` leaves the number itself out. */
type End = { at: number; open: boolean };

/** The numbers a schema takes. */
type Range = {
    floor: End | undefined;
    ceiling: End | undefined;
    step: number | undefined;
    whole: boolean;
};

/**
 * The number the engine drew, when its schema takes it, without the noise of the product that
 * made it (`1170 * 0.01` is `11.700000000000001`); else one drawn where the schema asks: the
 * engine keeps to its own window, and answers a date in seconds with a number below its floor.
 */
export function numberMet(
    value: unknown,
    schema: Record<string, unknown>,
    rng: () => number,
): unknown {
    if (typeof value !== 'number' || WRITTEN.some((key) => schema[key] !== undefined)) {
        return value;
    }

    const range = rangeOf(schema);
    const clean = noiseless(value, range.step);

    return takes(range, clean) ? clean : drawnIn(range, rng);
}

function rangeOf(schema: Record<string, unknown>): Range {
    const types: unknown[] = [schema['type']].flat();
    const whole = types.includes('integer') && !types.includes('number');
    const { multipleOf } = schema;
    const step = typeof multipleOf === 'number' && multipleOf > 0 ? multipleOf : undefined;

    return {
        floor: endOf(schema['minimum'], schema['exclusiveMinimum'], Math.max),
        ceiling: endOf(schema['maximum'], schema['exclusiveMaximum'], Math.min),
        step: whole ? wholeStep(step) : step,
        whole,
    };
}

/** The tighter of the two ways a schema writes one end; `true` is how OpenAPI 3.0 opens it. */
function endOf(
    bound: unknown,
    exclusive: unknown,
    tighter: (a: number, b: number) => number,
): End | undefined {
    const at = typeof bound === 'number' ? bound : undefined;

    if (typeof exclusive === 'number') {
        const open = at === undefined || tighter(at, exclusive) === exclusive;

        return { at: open ? exclusive : at, open };
    }

    return at === undefined ? undefined : { at, open: exclusive === true };
}

/** The smallest whole multiple of a step, so a whole number that is one of both can be drawn. */
function wholeStep(step: number | undefined): number {
    if (step === undefined) {
        return 1;
    }

    const scale = 10 ** decimalsOf(step);
    const digits = Math.round(step * scale);

    return digits / commonDivisor(digits, scale);
}

function commonDivisor(a: number, b: number): number {
    return b === 0 ? a : commonDivisor(b, a % b);
}

/** How many decimals a number is written with, its exponent counted. */
function decimalsOf(step: number): number {
    const [digits = '', exponent = '0'] = String(step).split('e');
    const written = digits.split('.')[1]?.length ?? 0;

    return Math.max(0, written - Number(exponent));
}

/** A multiple of a step written with the decimals of the step. */
function noiseless(value: number, step: number | undefined): number {
    if (step === undefined) {
        return value;
    }

    const rounded = Number(value.toFixed(Math.min(decimalsOf(step), 100)));

    return Math.abs(rounded - value) <= Math.abs(value) * NOISE ? rounded : value;
}

function takes({ floor, ceiling, step, whole }: Range, value: number): boolean {
    const multiple =
        step === undefined ||
        Math.abs(Math.round(value / step) * step - value) <= Math.abs(value) * NOISE;
    const inside = isPast(value, floor, 1) && isPast(value, ceiling, -1);

    return Number.isFinite(value) && inside && multiple && (!whole || Number.isInteger(value));
}

/** Whether a number is on the inner side of an end; `inward` is 1 for a floor, -1 for a ceiling. */
function isPast(value: number, end: End | undefined, inward: 1 | -1): boolean {
    if (end === undefined) {
        return true;
    }

    return value === end.at ? !end.open : (value - end.at) * inward > 0;
}

/** The two numbers a draw falls between; where the schema sets one end, a window beside it. */
function windowOf({ floor, ceiling, step }: Range): { low: number; high: number } {
    const anchor = floor?.at ?? ceiling?.at ?? 0;
    const span = Math.max(WINDOW, Math.abs(anchor) * 1e-9, (step ?? 0) * 2);
    const low = floor?.at ?? Math.min(-WINDOW, anchor - span);

    return { low, high: ceiling?.at ?? Math.max(WINDOW, low + span) };
}

/** A number of the range; where it holds none, the schema asks for what no number is. */
function drawnIn(range: Range, rng: () => number): number {
    const { low, high } = windowOf(range);

    if (range.step !== undefined) {
        return multipleIn(range, { low, high, step: range.step }, rng);
    }

    const drawn = low + rng() * (high - low);

    return takes(range, drawn) ? drawn : (low + high) / 2;
}

/** A multiple of the step between the two ends, those left out not counted. */
function multipleIn(
    range: Range,
    { low, high, step }: { low: number; high: number; step: number },
    rng: () => number,
): number {
    const lowest = Math.ceil(low / step - NOISE);
    const highest = Math.floor(high / step + NOISE);
    const first = takes(range, noiseless(lowest * step, step)) ? lowest : lowest + 1;
    const last = takes(range, noiseless(highest * step, step)) ? highest : highest - 1;
    const drawn = first + Math.floor(rng() * Math.max(1, last - first + 1));

    return noiseless(drawn * step, step);
}
