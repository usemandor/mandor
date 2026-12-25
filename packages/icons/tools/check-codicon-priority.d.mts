export function checkCodiconPriority(
    intention: string,
    source: { considered?: string[] | undefined; reason?: string | undefined },
    catalogue: { names: string[]; tags: string[]; description: string }[],
): void;
