import { Tabs } from '@/components/ui/tabs';

export type TabDef<T extends string> = { value: T; label: string; count?: number };

/** Underlined text tabs for course and assignment pages (adapter over the shared `Tabs`). */
export function TabStrip<T extends string>({ tabs, value, onChange }: { tabs: TabDef<T>[]; value: T; onChange: (v: T) => void; label?: string }) {
  return <Tabs<T> tabs={tabs.map((t) => ({ key: t.value, label: t.label, count: t.count }))} value={value} onChange={onChange} />;
}
