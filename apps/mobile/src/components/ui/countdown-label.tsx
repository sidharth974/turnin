import { useEffect, useState } from 'react';

import { Text, type AppTextProps } from '@/components/ui/text';
import { dueLabel, dueTone } from '@/lib/format';

/**
 * Live "Due in 3h" / "Overdue by 2d" label that re-renders every 30 s and colours itself
 * (overdue = danger, within 24 h = warn, later = muted). The text always carries the meaning.
 */
export function CountdownLabel({ iso, prefix, ...rest }: { iso: string | null | undefined; prefix?: string } & Omit<AppTextProps, 'children' | 'color'>) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  if (!iso) return null;
  const tone = dueTone(iso, now);
  return (
    <Text size={13} weight={tone === 'later' ? 'regular' : 'semibold'} color={tone === 'overdue' ? 'danger' : tone === 'soon' ? 'warn' : 'muted'} {...rest}>
      {prefix ? `${prefix} ` : ''}
      {dueLabel(iso, now)}
    </Text>
  );
}
