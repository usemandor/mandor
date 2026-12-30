import { IconButton } from '../button/IconButton.js';
import { Menu } from '../menu/Menu.js';
import { MenuContent } from '../menu/MenuContent.js';
import { MenuItem } from '../menu/MenuItem.js';
import { MenuTrigger } from '../menu/MenuTrigger.js';
import { TabsMark } from './TabsMark.js';

type TabsOverflowProps = {
    /** The sections the list leaves out of view, as it drew them. */
    hidden: readonly HTMLElement[];
    label: string;
    /** Opens the section chosen, by its value. */
    onChoose: (value: string) => void;
};

/**
 * The menu at the end of a strip too narrow for its sections: one line per section left out of
 * view, with the dot the strip gives it, read off the section as it stands when the menu
 * opens. Choosing one opens it, and the strip scrolls to keep the open section in view; the
 * focus goes back to the menu, which still holds the rest.
 *
 * It is named like the list, because it is the rest of it.
 */
export function TabsOverflow({ hidden, label, onChoose }: TabsOverflowProps) {
    if (hidden.length === 0) {
        return null;
    }

    return (
        <Menu>
            <MenuTrigger>
                <IconButton icon="chevron-down" iconSize="sm" label={label} size="xs" />
            </MenuTrigger>
            <MenuContent>
                {hidden.map((section) => (
                    <MenuItem
                        key={section.dataset['value']}
                        onSelect={() => {
                            onChoose(section.dataset['value'] ?? '');
                        }}
                    >
                        <span className="min-w-0 flex-1 truncate">{section.dataset['label']}</span>
                        <TabsMark
                            broken={section.dataset['broken'] !== undefined}
                            dirty={section.dataset['dirty'] !== undefined}
                            filled={section.dataset['filled'] !== undefined}
                        />
                    </MenuItem>
                ))}
            </MenuContent>
        </Menu>
    );
}
