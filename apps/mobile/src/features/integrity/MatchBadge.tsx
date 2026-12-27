import { CircleAlert, Link2, ShieldAlert } from 'lucide-react-native';

import { Badge } from '@/components/ui/primitives';

import { matchTone, percentLabel } from './copy';

/** Similarity score as a status token: icon + percentage (never colour alone). */
export function MatchBadge({ score }: { score: number }) {
  const t = matchTone(score);
  return <Badge label={percentLabel(score)} tone={t} icon={t === 'danger' ? ShieldAlert : t === 'warn' ? CircleAlert : Link2} />;
}
