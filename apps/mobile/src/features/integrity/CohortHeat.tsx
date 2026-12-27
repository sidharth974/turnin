import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Button } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { radius, space, TOUCH, withAlpha } from '@/theme/tokens';

import { clusters as buildClusters, matrix as buildMatrix, participants as buildParticipants, type MatchLite } from './cohort';
import { percentLabel } from './copy';

const MATRIX_MAX = 14;

/** Cohort summary: groups of students with strongly similar work, a ranking, and a score matrix for small cohorts. */
export function CohortHeat({ matches, onPick }: { matches: (MatchLite & { id: string })[]; onPick: (matchId: string) => void }) {
  const { colors } = useTheme();
  const [showMatrix, setShowMatrix] = useState(false);
  const live = useMemo(() => matches.filter((m) => m.status !== 'dismissed'), [matches]);
  const ps = useMemo(() => buildParticipants(live), [live]);
  const groups = useMemo(() => buildClusters(live, 0.6), [live]);
  const top = ps.slice(0, MATRIX_MAX);
  const grid = useMemo(() => buildMatrix(top, live), [top, live]);
  const best = useMemo(() => {
    const m = new Map<string, string>();
    const sorted = [...live].sort((a, b) => a.score - b.score);
    for (const x of sorted) {
      m.set(`${x.submission_a}|${x.submission_b}`, x.id);
      m.set(`${x.submission_b}|${x.submission_a}`, x.id);
    }
    return m;
  }, [live]);

  if (live.length === 0) {
    return <Text variant="meta" color="muted">No open similarity matches to summarise.</Text>;
  }
  return (
    <View style={{ gap: space.lg }}>
      {groups.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <Text variant="caption" weight="semibold" color="muted">GROUPS WITH SHARED WORK (60% OR MORE)</Text>
          {groups.slice(0, 6).map((g, i) => (
            <View key={i} accessible accessibilityLabel={`${g.ids.length} students with shared work, up to ${percentLabel(g.max)}: ${g.names.join(', ')}`} style={{ backgroundColor: colors.surface2, borderRadius: radius.thumb, padding: space.md, gap: 2 }}>
              <Text weight="semibold">{g.ids.length} students · up to {percentLabel(g.max)}</Text>
              <Text variant="meta" color="muted">{g.names.join(', ')}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text variant="meta" color="muted">No group of students shares 60% or more of their work.</Text>
      )}
      <View style={{ gap: space.sm }}>
        <Text variant="caption" weight="semibold" color="muted">HIGHEST SIMILARITY PER STUDENT</Text>
        {ps.slice(0, 8).map((p) => (
          <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }} accessible accessibilityLabel={`${p.name}, highest similarity ${percentLabel(p.max)}`}>
            <Text variant="meta" style={{ width: 120 }} numberOfLines={1}>{p.name}</Text>
            <View style={{ flex: 1, height: 8, borderRadius: radius.pill, backgroundColor: colors.surface2 }}>
              <View style={{ width: `${Math.round(p.max * 100)}%`, height: 8, borderRadius: radius.pill, backgroundColor: p.max >= 0.85 ? colors.danger : p.max >= 0.6 ? colors.warn : colors.accentInk }} />
            </View>
            <Text variant="meta" weight="bold" style={{ width: 44 }} align="right">{percentLabel(p.max)}</Text>
          </View>
        ))}
      </View>
      {top.length >= 2 ? (
        <View style={{ gap: space.sm }}>
          <Button label={showMatrix ? 'Hide matrix' : `Show matrix (top ${top.length})`} variant="ghost" compact onPress={() => setShowMatrix((v) => !v)} />
          {showMatrix ? (
            <ScrollView horizontal showsHorizontalScrollIndicator>
              <View>
                <View style={{ flexDirection: 'row', paddingLeft: 110 }}>
                  {top.map((p, j) => (
                    <View key={p.id} style={{ width: 44, alignItems: 'center' }}><Text variant="caption" color="muted">{j + 1}</Text></View>
                  ))}
                </View>
                {top.map((p, i) => (
                  <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text variant="caption" style={{ width: 110 }} numberOfLines={1}>{i + 1}. {p.name}</Text>
                    {top.map((q, j) => {
                      const v = grid[i]![j];
                      const id = best.get(`${p.id}|${q.id}`);
                      return (
                        <Pressable
                          key={q.id}
                          disabled={i === j || v === null || !id}
                          onPress={() => id && onPick(id)}
                          accessibilityRole="button"
                          accessibilityLabel={i === j ? `${p.name}` : v === null ? `${p.name} and ${q.name}: no match` : `${p.name} and ${q.name}: ${percentLabel(v)}`}
                          style={{ width: 44, height: TOUCH - 8, alignItems: 'center', justifyContent: 'center', margin: 1, borderRadius: 6, backgroundColor: i === j ? colors.surface2 : v === null ? 'transparent' : withAlpha(v >= 0.85 ? colors.danger : colors.warn, 0.15 + 0.6 * v) }}>
                          <Text variant="caption" weight="semibold">{i === j ? '' : v === null ? '' : Math.round(v * 100)}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
            </ScrollView>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
