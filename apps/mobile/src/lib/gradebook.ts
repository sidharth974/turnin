/** Gradebook pivot + CSV export (pure, unit-tested). */

export type GradeCell = { course_id: string; assignment_id: string; student_id: string; student_name: string; roll_no: string | null; status: string; score: number | null; points: number; is_late: boolean; published?: boolean };
export type GradeAssignment = { id: string; title: string; points: number };
export type GradeStudent = { id: string; name: string; roll_no: string | null; cells: Record<string, GradeCell | undefined>; total: number; possible: number; pct: number | null };

/** Rows of `v_grade_book` -> one row per student, in the order of `assignments`. Only graded cells count toward totals. */
export function pivotGradeBook(rows: GradeCell[], assignments: GradeAssignment[]): GradeStudent[] {
  const ids = new Set(assignments.map((a) => a.id));
  const map = new Map<string, GradeStudent>();
  for (const r of rows) {
    if (!ids.has(r.assignment_id)) continue;
    const s = map.get(r.student_id) ?? { id: r.student_id, name: r.student_name, roll_no: r.roll_no, cells: {}, total: 0, possible: 0, pct: null };
    s.cells[r.assignment_id] = r;
    map.set(r.student_id, s);
  }
  for (const s of map.values()) {
    for (const c of Object.values(s.cells)) {
      if (c && c.score != null && c.status === 'graded') {
        s.total += c.score;
        s.possible += c.points;
      }
    }
    s.total = Math.round(s.total * 100) / 100;
    s.pct = s.possible > 0 ? Math.round((s.total / s.possible) * 1000) / 10 : null;
  }
  return [...map.values()].sort((a, b) => (a.roll_no ?? '').localeCompare(b.roll_no ?? '', undefined, { numeric: true }) || a.name.localeCompare(b.name));
}

/** RFC 4180 escaping; also neutralises spreadsheet formula injection (= + - @ at the start). */
export function csvEscape(v: string | number | null | undefined): string {
  if (v == null) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildGradebookCsv(assignments: GradeAssignment[], students: GradeStudent[]): string {
  const header = ['Roll no', 'Name', ...assignments.map((a) => `${a.title} (/${a.points})`), 'Total', 'Out of', 'Percent'];
  const lines = [header.map(csvEscape).join(',')];
  for (const s of students) {
    const cells = assignments.map((a) => {
      const c = s.cells[a.id];
      if (!c) return '';
      if (c.status === 'excused') return 'EX';
      if (c.score != null && c.status === 'graded') return c.score;
      return c.status === 'missing' ? 'MISSING' : c.status === 'submitted' || c.status === 'late' ? 'SUBMITTED' : '';
    });
    lines.push([s.roll_no, s.name, ...cells, s.total, s.possible, s.pct ?? ''].map(csvEscape).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}
