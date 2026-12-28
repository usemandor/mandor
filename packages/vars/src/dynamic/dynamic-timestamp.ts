/** Seconds since the Unix epoch, as an integer, for `{{$timestamp}}`. */
export function dynamicTimestamp(): string {
    return String(Math.floor(Date.now() / 1000));
}

/** The same moment in UTC with its milliseconds, as Postman writes `{{$isoTimestamp}}`. */
export function dynamicIsoTimestamp(): string {
    return new Date().toISOString();
}
