import { useQuery } from '@tanstack/react-query';

import { readOne, readRows, view } from '@/lib/api/core';
import type { AgendaItem } from '@/lib/agenda';
import { keys, useRealtimeInvalidate } from '@/lib/query';

export type { AgendaItem } from '@/lib/agenda';
export type MyStats = { streak_current: number; streak_best: number; submitted_total: number; on_time_total: number; on_time_rate: number; avg_score_pct: number | null; due_this_week: number; open_doubts: number };

/** `v_agenda`: assignment deadlines and scheduled sessions of my courses, soonest first. */
export function useAgenda() {
  useRealtimeInvalidate('course_posts', [keys.agenda]);
  return useQuery({ queryKey: keys.agenda, queryFn: () => readRows<AgendaItem>(view('v_agenda').order('at', { ascending: true })) });
}

export function useMyStats() {
  return useQuery({ queryKey: keys.myStats, queryFn: () => readOne<MyStats>(view('v_my_stats').limit(1)) });
}
