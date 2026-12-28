import { Grid, Select, Tabs } from 'antd';
import { useState } from 'react';

/** Tabs of a page. On a phone, more than four tabs become one list, so no section hides off the side of the screen. */
export function Sections({ items, activeKey, onChange, ...rest }) {
  const wide = Grid.useBreakpoint().md !== false; const [own, setOwn] = useState(items[0].key); const key = activeKey ?? own; const go = (k) => { setOwn(k); onChange?.(k); }; const list = !wide && items.length > 4;
  return <>{list && <Select className="section-pick mb-4! w-full" size="large" aria-label="Section" value={key} onChange={go} listHeight={420} options={items.map((i) => ({ value: i.key, label: i.label }))} />}
    <Tabs {...rest} items={items} activeKey={key} onChange={go} {...(list && { renderTabBar: () => null })} /></>;
}
