import { useShellStore } from '@mandor/shell';

/** The origin whose history is on screen: the one asked for, or the one the window works in. */
export function useViewedOrigin(): { id: string; name: string } {
    const id = useShellStore((state) => state.changesOriginId ?? state.activeOriginId ?? 'local');
    const name = useShellStore((state) => state.origins.find((each) => each.id === id)?.name ?? '');

    return { id, name };
}
