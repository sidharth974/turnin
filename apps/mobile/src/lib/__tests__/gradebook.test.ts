import { buildGradebookCsv, csvEscape, pivotGradeBook, type GradeCell } from '@/lib/gradebook';

const A = [
  { id: 'a1', title: 'Lab 1', points: 10 },
  { id: 'a2', title: 'Quiz, "final"', points: 20 },
];
const cell = (o: Partial<GradeCell>): GradeCell => ({ course_id: 'c', assignment_id: 'a1', student_id: 's1', student_name: 'Ada', roll_no: '2', status: 'graded', score: 8, points: 10, is_late: false, ...o });

describe('gradebook', () => {
  const rows = [
    cell({}),
    cell({ assignment_id: 'a2', score: 15, points: 20 }),
    cell({ student_id: 's2', student_name: 'Bob', roll_no: '10', status: 'missing', score: null }),
    cell({ student_id: 's2', student_name: 'Bob', roll_no: '10', assignment_id: 'a2', status: 'excused', score: null, points: 20 }),
    cell({ assignment_id: 'unknown' }),
  ];
  test('pivot totals only graded cells and sorts by roll number numerically', () => {
    const p = pivotGradeBook(rows, A);
    expect(p.map((s) => s.name)).toEqual(['Ada', 'Bob']);
    expect(p[0]).toMatchObject({ total: 23, possible: 30, pct: 76.7 });
    expect(p[1].pct).toBeNull();
  });
  test('csvEscape quoting and formula injection', () => {
    expect(csvEscape('a,b')).toBe('"a,b"');
    expect(csvEscape('say "hi"')).toBe('"say ""hi"""');
    expect(csvEscape('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvEscape('-5')).toBe('-5');
    expect(csvEscape(null)).toBe('');
  });
  test('csv layout', () => {
    const csv = buildGradebookCsv(A, pivotGradeBook(rows, A));
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe('Roll no,Name,Lab 1 (/10),"Quiz, ""final"" (/20)",Total,Out of,Percent');
    expect(lines[1]).toBe('2,Ada,8,15,23,30,76.7');
    expect(lines[2]).toBe('10,Bob,MISSING,EX,0,0,');
  });
});
