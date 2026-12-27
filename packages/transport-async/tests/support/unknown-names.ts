import dns from 'node:dns';
import { vi } from 'vitest';

/** A resolver that knows no name, the way Windows knows none under `.localhost`. */
export function knowingNoName(): void {
    vi.spyOn(dns, 'lookup').mockImplementation((...args: unknown[]) => {
        const done = args.at(-1) as (error: Error) => void;

        done(Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' }));
    });
}
