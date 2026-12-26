import { useState } from 'react';

/** What the parts of a sheet measure by: the lines of a text and the rows of a table. */
type Room = { lines: number; rows: number };

/** While `held`, the room stays what it was when it began to be, so typing moves nothing. */
export function useHeldRoom(held: boolean, room: Room): Room {
    const [kept, setKept] = useState<Room | null>(null);

    if (held && kept === null) {
        setKept(room);
    }

    if (!held && kept !== null) {
        setKept(null);
    }

    return kept ?? room;
}
