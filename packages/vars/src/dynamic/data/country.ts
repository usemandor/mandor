/** A city, its centre and, where the numbering plan keeps one, a phone range for fiction. */
export type City = readonly [name: string, latitude: number, longitude: number, phone?: string];

export type Country = {
    name: string;
    code: string;
    currency: string;
    /** How an address is written there, with `{number}` and `{street}`. */
    address: string;
    streets: readonly string[];
    cities: readonly City[];
};
