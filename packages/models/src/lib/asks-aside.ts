type HeldKeys = Readonly<Record<'altKey' | 'ctrlKey' | 'metaKey', boolean>>;

/** Whether the keys held ask to open beside what is being read, instead of over it. */
export function asksAside({ altKey, ctrlKey, metaKey }: HeldKeys): boolean {
    return altKey || ctrlKey || metaKey;
}
