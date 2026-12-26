/** What an answer said of a thing, kept under the name a person reads. */
type Held = { id?: string; hash?: string; name?: string };

const PLACEHOLDER = /<(?<field>id|hash|name) of (?<key>[^>]+)>/gu;
const GLOBALS = new Set(['get_globals', 'update_globals']);

function textOf(value: unknown): string | undefined {
    return typeof value === 'string' ? value : undefined;
}

/** What an answer gives for later calls; only a doc names the file it wrote. */
function heldBy(answer: Record<string, unknown>): Held {
    const saved = answer['savedExample'] as { hash?: unknown } | undefined;
    const found = {
        id: textOf(answer['id']),
        hash: textOf(answer['hash']) ?? textOf(saved?.hash),
        name: textOf(answer['title']) === undefined ? undefined : textOf(answer['name']),
    };

    return Object.fromEntries(Object.entries(found).filter(([, value]) => value !== undefined));
}

/**
 * Turns what the skill writes into what a tool takes: each `<id of …>` for what an earlier answer
 * gave, and the addresses and folders it shows for those of the test.
 */
export class SkillAnswers {
    private readonly held = new Map<string, Held>();

    constructor(private readonly places: Readonly<Record<string, string>>) {}

    input(written: string): Record<string, unknown> {
        return this.filled(JSON.parse(written)) as Record<string, unknown>;
    }

    keep(tool: string, input: Record<string, unknown>, answer: Record<string, unknown>): void {
        const key = GLOBALS.has(tool) ? 'globals' : this.keyOf(input);

        if (key !== undefined) {
            this.held.set(key, { ...this.held.get(key), ...heldBy(answer) });
        }
    }

    /** The name the thing a call is about goes by. */
    private keyOf(input: Record<string, unknown>): string | undefined {
        return (
            this.known(input['id']) ??
            textOf(input['environment']) ??
            this.known(input['name']) ??
            textOf(input['title']) ??
            textOf(input['name']) ??
            textOf(input['workspace'])
        );
    }

    private known(value: unknown): string | undefined {
        const found = [...this.held].find(([, each]) => each.id === value || each.name === value);

        return value === undefined ? undefined : found?.[0];
    }

    private filled(value: unknown): unknown {
        if (typeof value === 'string') {
            return this.text(value);
        }

        if (Array.isArray(value)) {
            return value.map((each) => this.filled(each));
        }

        if (value === null || typeof value !== 'object') {
            return value;
        }

        return Object.fromEntries(
            Object.entries(value).map(([key, each]) => [key, this.filled(each)]),
        );
    }

    private text(written: string): string {
        const placed = Object.entries(this.places).reduce(
            (text, [shown, real]) => text.replaceAll(shown, real),
            written,
        );

        return placed.replaceAll(PLACEHOLDER, (all, field: keyof Held, key: string) => {
            const value = this.held.get(key)?.[field];

            if (value === undefined) {
                throw new Error(`No earlier answer gave ${all}.`);
            }

            return value;
        });
    }
}
