import { useArrival } from '@mandor/shell';
import { useEffect } from 'react';

/**
 * Shows the schema beside the composer when somebody asks to be taken into that of the composed
 * event: a message the composer claims has no tab of its own to show it in.
 */
export function useComposedSchemaArrival(
    eventResource: string | undefined,
    show: (section: 'schema') => void,
): void {
    const arrival = useArrival(eventResource, 'schema');

    useEffect(() => {
        if (arrival !== null) {
            show('schema');
        }
    }, [arrival, show]);
}
