import { ASSIGNMENTS, COURSES, aid } from './content';
import { AARAV, PROF, STUDENTS } from './people';
import { CASE_AARAV, CASE_DIYA, doubtId, groupId } from './social';
import { subId } from './subs';
import { uid, NS } from './util';

export { buildTables } from './world';
export type { Tables } from './world';
export { handleRpc, handleFunction, RpcError } from './rpc';
export type { Ctx } from './rpc';
export { meFor } from './people';
export type { Role } from './people';

/** Stable ids referenced by the route lists (see ../lib/routes.mjs). */
function labels(): Record<string, string> {
  const m: Record<string, string> = {};
  COURSES.forEach((c) => { m[c.id] = `c${c.idx}`; });
  ASSIGNMENTS.forEach((a) => { m[aid(a.idx)] = `a${a.idx}`; for (let si = 0; si < 14; si++) m[subId(a.idx, si)] = `sub-a${a.idx}-s${si}`; });
  for (let n = 1; n <= 8; n++) { m[doubtId(n)] = `doubt${n}`; m[uid(NS.regrade, n)] = `rg${n}`; m[uid(NS.match, n)] = `match${n}`; }
  for (let n = 1; n <= 5; n++) m[groupId(n)] = `group${n}`;
  m[CASE_AARAV] = 'case-aarav'; m[CASE_DIYA] = 'case-diya';
  return m;
}

export const IDS = {
  /** uuid -> short label, used to name screenshot files. */
  labels: labels(),
  course: (n: number) => COURSES[n - 1]!.id,
  assignment: (n: number) => aid(n),
  /** Submission of student `si` (0 = Aarav, the signed-in student) on assignment `a`. */
  submission: (a: number, si = 0) => subId(a, si),
  doubt: doubtId,
  group: groupId,
  caseAarav: CASE_AARAV,
  caseDiya: CASE_DIYA,
  regrade: (n: number) => uid(NS.regrade, n),
  match: (n: number) => uid(NS.match, n),
  user: { student: AARAV.id, prof: PROF.id, classmate: STUDENTS[1]!.id },
  assignmentCount: ASSIGNMENTS.length,
};
