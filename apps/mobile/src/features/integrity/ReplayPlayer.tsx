import { CircleAlert, Clock, Pause, Play, ShieldAlert, SkipBack, SkipForward } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Badge, Chip, IconButton , HAIRLINE } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { MONO } from '@/features/codelab/mono';
import { dateTimeLabel } from '@/lib/format';
import { useTheme } from '@/theme/theme-provider';
import { radius, space, withAlpha } from '@/theme/tokens';

import { Scrubber, type ScrubMarker } from './Scrubber';
import { normalizeRanges, segmentText } from './ranges';
import { buildFrames, elapsedLabel, frameDelay, PLAY_SPEEDS, WRITTEN_FILE, type RevisionLike } from './replay';

const MARKER_TEXT = { paste: 'paste attempt blocked', unexplained: 'text appeared without typing', gap: 'long pause' } as const;

/** Writing timeline: scrub or play through saved drafts; text added since the previous draft is highlighted. */
export function ReplayPlayer({ revisions, height = 360 }: { revisions: RevisionLike[]; height?: number }) {
  const { colors } = useTheme();
  const frames = useMemo(() => buildFrames(revisions), [revisions]);
  const [i, setI] = useState(Math.max(0, frames.length - 1));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(2);
  const [file, setFile] = useState<string | null>(null);
  const last = frames.length - 1;

  const [count, setCount] = useState(frames.length);
  if (count !== frames.length) {
    setCount(frames.length);
    setI(Math.max(0, frames.length - 1));
    setPlaying(false);
  }

  useEffect(() => {
    if (!playing) return;
    if (i >= last) return;
    const t = setTimeout(() => {
      setI(Math.min(last, i + 1));
      if (i + 1 >= last) setPlaying(false);
    }, frameDelay(speed));
    return () => clearTimeout(t);
  }, [playing, i, last, speed]);

  if (frames.length === 0) {
    return (
      <View style={{ padding: space.lg, gap: 4 }}>
        <Text weight="medium">No saved drafts</Text>
        <Text variant="meta" color="muted">Drafts are saved while a student writes in the Turnin editor. There are none for this submission, for example because it was written outside the editor.</Text>
      </View>
    );
  }
  const f = frames[Math.min(i, last)]!;
  const names = Object.keys(f.files).sort();
  const current = file && names.includes(file) ? file : (names[0] ?? WRITTEN_FILE);
  const text = f.files[current] ?? '';
  const segs = segmentText(text, normalizeRanges(f.added[current] ?? [], text.length));
  const markers: ScrubMarker[] = frames.flatMap((fr) => fr.markers.map((kind) => ({ index: fr.index, kind })));

  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <IconButton icon={SkipBack} label="Previous draft" onPress={() => (setPlaying(false), setI(Math.max(0, i - 1)))} disabled={i <= 0} />
        <IconButton icon={playing ? Pause : Play} label={playing ? 'Pause' : 'Play'} onPress={() => (i >= last ? (setI(0), setPlaying(true)) : setPlaying((p) => !p))} />
        <IconButton icon={SkipForward} label="Next draft" onPress={() => (setPlaying(false), setI(Math.min(last, i + 1)))} disabled={i >= last} />
        <View style={{ flex: 1 }}>
          <Scrubber
            label="Draft timeline"
            value={i}
            max={last}
            markers={markers}
            valueText={`Draft ${i + 1} of ${frames.length}, ${elapsedLabel(frames, i)} into the session`}
            onChange={(v) => (setPlaying(false), setI(v))}
          />
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' }}>
        <Text variant="meta" weight="medium">Draft {i + 1} of {frames.length}</Text>
        <Text variant="meta" color="muted">{f.at ? dateTimeLabel(new Date(f.at).toISOString()) : ''} · {elapsedLabel(frames, i)} in</Text>
        <View style={{ flex: 1 }} />
        {PLAY_SPEEDS.map((s) => (
          <Chip key={s} label={`${s}x`} selected={speed === s} onPress={() => setSpeed(s)} />
        ))}
      </View>
      <Text variant="caption" color="muted" style={{ flexShrink: 1 }}>
        Typed in this step: {f.typed} · Added text highlighted: {f.addedChars} characters
        {f.blocked > 0 ? ` · Blocked paste: ${f.blocked}` : ''}
        {f.unexplained > 0 ? ` · Appeared without typing: ${f.unexplained}` : ''}
        {f.gapSeconds > 0 ? ` · ${f.gapSeconds >= 120 ? Math.round(f.gapSeconds / 60) + ' min' : f.gapSeconds + ' s'} since previous draft` : ''}
      </Text>
      {f.markers.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }} accessibilityLiveRegion="polite">
          {f.markers.map((m) => (
            <Badge key={m} label={MARKER_TEXT[m]} tone={m === 'paste' ? 'danger' : m === 'unexplained' ? 'warn' : 'neutral'} icon={m === 'paste' ? ShieldAlert : m === 'unexplained' ? CircleAlert : Clock} />
          ))}
        </View>
      ) : null}
      {names.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          {names.map((n) => (
            <Chip key={n} label={n + (f.added[n]?.length ? ' +' : '')} selected={n === current} onPress={() => setFile(n)} />
          ))}
        </ScrollView>
      ) : null}
      <View style={{ height, borderRadius: radius.field, borderWidth: HAIRLINE, borderColor: colors.border, overflow: 'hidden' }}>
        <ScrollView nestedScrollEnabled contentContainerStyle={{ padding: space.md }}>
          <View>
            <Text selectable style={{ fontFamily: MONO, fontSize: 13, lineHeight: 19 }}>
              {text === '' ? ' ' : segs.map((s) => (
                <Text key={s.start} style={{ fontFamily: MONO, fontSize: 13, lineHeight: 19, backgroundColor: s.hit ? withAlpha(colors.ok, 0.16) : 'transparent' }}>
                  {s.text}
                </Text>
              ))}
            </Text>
          </View>
        </ScrollView>
      </View>
      <Text variant="caption" color="muted" style={{ flexShrink: 1 }}>Green background: text added since the previous draft. Drafts are snapshots taken about every 20 seconds of activity, so short edits between them are not shown.</Text>
    </View>
  );
}
