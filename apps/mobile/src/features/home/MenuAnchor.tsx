import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Menu, useMenu, type MenuEntry } from '@/components/ui/popover';

/** Wraps a trigger area and opens a `Menu` under it: `children(show)` calls `show()` from any button inside. */
export function MenuAnchor({ items, children }: { items: MenuEntry[]; children: (show: () => void) => ReactNode }) {
  const { anchor, setAnchor, open, close, show } = useMenu();
  return (
    <View>
      <View ref={setAnchor} collapsable={false}>
        {children(show)}
      </View>
      <Menu visible={open} onClose={close} anchor={anchor} items={items} align="start" minWidth={260} />
    </View>
  );
}
