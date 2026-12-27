/**
 * Side-by-side comparison of two submissions with the matched blocks highlighted on both sides. Ranges are mapped
 * with the same rule as the server (files sorted by name, joined by "\n"; written answers: answer_text).
 */
import { ChevronDown, ChevronUp, Link2 } from 'lucide-react-native';
import { useMemo, useRef, useState, type ComponentRef, type MutableRefObject, type RefObject } from 'react';
import { ScrollView, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { useBreakpoint } from '@/components/ui/layout';
import { Chip, IconButton } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { MONO } from '@/features/codelab/mono';
import type { MatchedSubmission, SimilarityMatchesRow } from '@/lib/api/integrity';
import { useTheme } from '@/theme/theme-provider';
import { radius, space, withAlpha } from '@/theme/tokens';

import { percentLabel } from './copy';
import { blockStarts, buildRows, concatFiles, coverage, normalizeRanges, textDoc, type DocRow } from './ranges';

type SV = ComponentRef<typeof ScrollView>;
const LINE_H = 20;
const HEADER_H = 30;

type Side = { name: string; rows: DocRow[]; blocks: number[]; cover: number; ys: Map<number, number> };

export function buildSide(sub: MatchedSubmission | null, name: string, kind: 'code' | 'text', ranges: unknown): Side {
  const doc = kind === 'code' ? concatFiles(sub?.code?.files ?? {}) : textDoc(sub?.answer_text ?? '');
  const rs = normalizeRanges(ranges, doc.text.length);
  const rows = buildRows(doc, rs, { headers: kind === 'code' && doc.parts.length > 1 });
  return { name, rows, blocks: blockStarts(rows), cover: coverage(rs, doc.text.length), ys: new Map() };
}

function Pane({ side, kind, scrollRef, onScroll, height, lineRef }: { side: Side; kind: 'code' | 'text'; scrollRef: RefObject<SV | null>; onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void; height: number; lineRef: MutableRefObject<Map<number, number>> }) {
  const { colors } = useTheme();
  const code = kind === 'code';
  const maxLen = useMemo(() => side.rows.reduce((m, r) => (r.kind === 'line' ? Math.max(m, r.text.length) : m), 0), [side.rows]);
  const body = (
    <View style={{ paddingVertical: space.sm, minWidth: code ? Math.max(300, (maxLen + 8) * 7.4) : undefined }}>
      {side.rows.map((r, i) =>
        r.kind === 'header' ? (
          <View key={i} onLayout={(e: LayoutChangeEvent) => lineRef.current.set(i, e.nativeEvent.layout.y)} style={{ height: HEADER_H, justifyContent: 'center', paddingHorizontal: space.md, backgroundColor: colors.surface2 }}>
            <Text variant="caption" weight="semibold" numberOfLines={1}>
              {r.file} · {r.total > 0 ? percentLabel(r.matched / r.total) : '0%'} matched
            </Text>
          </View>
        ) : (
          <View key={i} onLayout={(e: LayoutChangeEvent) => lineRef.current.set(i, e.nativeEvent.layout.y)} style={{ flexDirection: 'row', minHeight: LINE_H, ...(code ? { height: LINE_H } : null), backgroundColor: r.hit ? withAlpha(colors.warn, 0.18) : 'transparent', borderLeftWidth: 3, borderLeftColor: r.hit ? colors.warn : 'transparent' }}>
            {code ? <Text style={{ fontFamily: MONO, fontSize: 11, width: 36, textAlign: 'right', paddingRight: 8, lineHeight: LINE_H }} color="muted">{r.no}</Text> : null}
            <Text style={{ fontFamily: code ? MONO : undefined, fontSize: code ? 12 : 14, lineHeight: code ? LINE_H : 21, paddingHorizontal: code ? 0 : space.sm, flexShrink: code ? 0 : 1 }} {...(code ? {} : { selectable: true })}>
              {r.segments.map((s) => (
                <Text key={s.start} style={{ fontFamily: code ? MONO : undefined, fontSize: code ? 12 : 14, lineHeight: code ? LINE_H : 21, fontWeight: s.hit ? '700' : '400', backgroundColor: s.hit ? withAlpha(colors.warn, 0.32) : 'transparent' }}>
                  {s.text === '' ? ' ' : s.text}
                </Text>
              ))}
            </Text>
          </View>
        ),
      )}
    </View>
  );
  return (
    <View style={{ height, borderRadius: radius.thumb, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
      <ScrollView ref={scrollRef} onScroll={onScroll} scrollEventThrottle={16} nestedScrollEnabled showsVerticalScrollIndicator>
        {code ? (
          <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator>
            {body}
          </ScrollView>
        ) : (
          body
        )}
      </ScrollView>
    </View>
  );
}

export function SideBySide({ match, a, b }: { match: SimilarityMatchesRow; a: MatchedSubmission | null; b: MatchedSubmission | null }) {
  const { isWide, height: winH } = useBreakpoint();
  const { colors } = useTheme();
  const A = useMemo(() => buildSide(a, match.name_a, match.kind, match.ranges?.a), [a, match]);
  const B = useMemo(() => buildSide(b, match.name_b, match.kind, match.ranges?.b), [b, match]);
  const refA = useRef<SV | null>(null);
  const refB = useRef<SV | null>(null);
  const ysA = useRef<Map<number, number>>(new Map());
  const ysB = useRef<Map<number, number>>(new Map());
  const dims = useRef({ a: { c: 1, v: 1 }, b: { c: 1, v: 1 } });
  const lock = useRef<'a' | 'b' | null>(null);
  const [linked, setLinked] = useState(true);
  const [blockA, setBlockA] = useState(-1);
  const [blockB, setBlockB] = useState(-1);
  const paneH = isWide ? Math.min(640, Math.max(360, winH - 360)) : 300;

  const sync = (from: 'a' | 'b', e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    dims.current[from] = { c: contentSize.height, v: layoutMeasurement.height };
    if (!linked) return;
    if (lock.current && lock.current !== from) return; // echo of our own programmatic scroll
    const mine = dims.current[from];
    const other = dims.current[from === 'a' ? 'b' : 'a'];
    const frac = mine.c > mine.v ? contentOffset.y / (mine.c - mine.v) : 0;
    const y = frac * Math.max(0, other.c - other.v);
    lock.current = from;
    (from === 'a' ? refB : refA).current?.scrollTo({ y, animated: false });
    setTimeout(() => {
      if (lock.current === from) lock.current = null;
    }, 60);
  };

  const jump = (dir: 1 | -1) => {
    const na = A.blocks.length ? (blockA + dir + A.blocks.length) % A.blocks.length : -1;
    const nb = B.blocks.length ? (blockB + dir + B.blocks.length) % B.blocks.length : -1;
    setBlockA(na);
    setBlockB(nb);
    lock.current = 'a';
    if (na >= 0) refA.current?.scrollTo({ y: Math.max(0, (ysA.current.get(A.blocks[na]!) ?? 0) - 30), animated: true });
    if (nb >= 0) refB.current?.scrollTo({ y: Math.max(0, (ysB.current.get(B.blocks[nb]!) ?? 0) - 30), animated: true });
    setTimeout(() => (lock.current = null), 500);
  };

  const heading = (s: Side, n: number) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingBottom: space.xs }}>
      <Text weight="semibold" style={{ flex: 1 }} numberOfLines={1}>{s.name}</Text>
      <Text variant="caption" color="muted">{percentLabel(s.cover)} of this work matched · {n} {n === 1 ? 'block' : 'blocks'}</Text>
    </View>
  );

  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
        <Text variant="rowTitle">{percentLabel(match.score)} similar</Text>
        <Text variant="meta" color="muted">{match.kind === 'code' ? 'Code' : 'Written answer'}</Text>
        <View style={{ flex: 1 }} />
        <IconButton icon={ChevronUp} label="Previous matched block" onPress={() => jump(-1)} disabled={!A.blocks.length && !B.blocks.length} />
        <IconButton icon={ChevronDown} label="Next matched block" onPress={() => jump(1)} disabled={!A.blocks.length && !B.blocks.length} />
        <Chip label="Linked scroll" icon={Link2} selected={linked} onPress={() => setLinked((v) => !v)} />
      </View>
      <View style={{ flexDirection: isWide ? 'row' : 'column', gap: space.md }}>
        <View style={{ flex: 1 }}>
          {heading(A, A.blocks.length)}
          <Pane side={A} kind={match.kind} scrollRef={refA} onScroll={(e) => sync('a', e)} height={paneH} lineRef={ysA} />
        </View>
        <View style={{ flex: 1 }}>
          {heading(B, B.blocks.length)}
          <Pane side={B} kind={match.kind} scrollRef={refB} onScroll={(e) => sync('b', e)} height={paneH} lineRef={ysB} />
        </View>
      </View>
      <Text variant="caption" color="muted" style={{ color: colors.muted }}>
        Highlighted, bold text with a side bar is a run of matching content. Variable names, comments and spacing are ignored by the comparison. Shared starter code is excluded. A match is a prompt to look closer, not a verdict.
      </Text>
    </View>
  );
}
