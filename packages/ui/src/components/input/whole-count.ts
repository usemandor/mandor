/** Whether what is typed is a whole count worth keeping: digits only, and no less than the floor. */
export function isWholeCount(raw: string, min: number): boolean {
    return /^\d+$/u.test(raw) && Number(raw) >= min;
}

/** Whether what is typed says that count: the one draft that outlives a new value of its owner. */
export function saysWholeCount(raw: string, value: number, min: number): boolean {
    return isWholeCount(raw, min) && Number(raw) === value;
}
