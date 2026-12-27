/**
 * Pure helpers for roster enrollment: email/phone normalisation and a forgiving CSV/TSV parser
 * (header detection in any column order, quoted fields, BOM, `,` `;` tab `|` delimiters, Excel-pasted TSV).
 */

export const MAX_ROSTER_ROWS = 2000;

export function normalizeEmail(input: string | null | undefined): string | null {
  const s = (input ?? '').trim().toLowerCase().replace(/^mailto:/, '');
  return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(s) ? s : null;
}

/**
 * -> E.164 (`+919876543210`) or null. Accepts `+91 98765-43210`, `0091...`, `(555) 123-4567`.
 * Numbers without a country code use `defaultDial` (e.g. `+91`), dropping one leading trunk `0`.
 */
export function normalizePhone(input: string | null | undefined, defaultDial = '+91'): string | null {
  let s = (input ?? '').trim();
  if (!s) return null;
  if (!/^[+\d\s().-]+$/.test(s)) return null;
  const hadPlus = s.startsWith('+');
  let digits = s.replace(/\D/g, '');
  if (!hadPlus && digits.startsWith('00')) {
    digits = digits.slice(2);
    s = '+';
  } else if (!hadPlus) {
    const dial = defaultDial.replace(/\D/g, '');
    const national = digits.replace(/^0/, '');
    // A number that already starts with the country code and has the right length is taken as international.
    digits = national.startsWith(dial) && national.length >= dial.length + 8 ? national : dial + national;
  }
  const e164 = `+${digits}`;
  return /^\+[1-9]\d{7,14}$/.test(e164) ? e164 : null;
}

export type RosterRow = { roll_no: string | null; full_name: string; email: string | null; phone: string | null };
export type RosterParseError = { /** 1-based line number in the pasted text. */ line: number; reason: string; raw: string };
export type RosterColumns = { roll: number; name: number; email: number; phone: number };
export type RosterParseResult = {
  rows: (RosterRow & { line: number })[];
  errors: RosterParseError[];
  /** Whether the first line was recognised as a header. */
  hadHeader: boolean;
  columns: RosterColumns;
  delimiter: string;
};

const HEADER_ALIASES: Record<keyof RosterColumns, string[]> = {
  roll: ['roll', 'rollno', 'rollnumber', 'rollnum', 'rno', 'enrollment', 'enrolment', 'enrollmentno', 'enrolmentno', 'regno', 'registration', 'registrationno', 'registrationnumber', 'prn', 'studentid', 'id', 'seatno', 'admissionno', 'uid', 'sid'],
  name: ['name', 'fullname', 'studentname', 'student', 'nameofstudent', 'candidate', 'candidatename'],
  email: ['email', 'emailid', 'emailaddress', 'mail', 'mailid', 'studentemail', 'collegeemail', 'institutionalemail'],
  phone: ['phone', 'phoneno', 'phonenumber', 'mobile', 'mobileno', 'mobilenumber', 'contact', 'contactno', 'contactnumber', 'cell', 'whatsapp', 'tel', 'telephone'],
};

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Splits text into rows of cells honouring quotes, escaped quotes and newlines inside quotes. */
export function splitDelimited(text: string, delimiter: string): { cells: string[]; line: number }[] {
  const out: { cells: string[]; line: number }[] = [];
  let cells: string[] = [];
  let cur = '';
  let inQ = false;
  let line = 1;
  let startLine = 1;
  const pushCell = () => {
    cells.push(cur);
    cur = '';
  };
  const pushRow = () => {
    pushCell();
    if (cells.some((c) => c.trim() !== '')) out.push({ cells, line: startLine });
    cells = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQ = false;
      } else {
        if (ch === '\n') line++;
        cur += ch;
      }
    } else if (ch === '"' && cur.trim() === '') {
      inQ = true;
      cur = '';
    } else if (ch === delimiter) pushCell();
    else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      pushRow();
      line++;
      startLine = line;
    } else if (ch === '\n') {
      pushRow();
      line++;
      startLine = line;
    } else cur += ch;
  }
  if (cur !== '' || cells.length) pushRow();
  return out;
}

function detectDelimiter(text: string): string {
  const firstLines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 5);
  const cands = ['\t', ',', ';', '|'];
  let best = ',';
  let bestScore = 0;
  for (const d of cands) {
    const counts = firstLines.map((l) => splitDelimited(l, d)[0]?.cells.length ?? 1);
    const min = Math.min(...counts);
    if (min > 1 && min * 10 + (d === '\t' ? 1 : 0) > bestScore) {
      bestScore = min * 10 + (d === '\t' ? 1 : 0);
      best = d;
    }
  }
  return best;
}

const looksEmail = (v: string) => v.includes('@');
const looksPhone = (v: string) => /^[+\d\s().-]{7,}$/.test(v.trim()) && v.replace(/\D/g, '').length >= 8;
const looksName = (v: string) => /[A-Za-z\u00C0-\u024F]{2}/.test(v) && !/\d/.test(v);

/** Pick columns by content when there is no header row. */
function inferColumns(rows: string[][]): RosterColumns {
  const width = Math.max(...rows.map((r) => r.length));
  const score = (test: (v: string) => boolean) =>
    Array.from({ length: width }, (_, c) => rows.filter((r) => r[c] && test(r[c].trim())).length);
  const emailS = score(looksEmail);
  const phoneS = score((v) => !looksEmail(v) && looksPhone(v));
  const nameS = score((v) => !looksEmail(v) && looksName(v));
  const used = new Set<number>();
  const pick = (s: number[]): number => {
    let bi = -1;
    for (let i = 0; i < s.length; i++) if (!used.has(i) && s[i] > 0 && (bi === -1 || s[i] > s[bi])) bi = i;
    if (bi >= 0) used.add(bi);
    return bi;
  };
  const email = pick(emailS);
  const phone = pick(phoneS);
  const name = pick(nameS);
  // Roll = the first remaining column.
  let roll = -1;
  for (let i = 0; i < width; i++) if (!used.has(i)) { roll = i; break; }
  return { roll, name, email, phone };
}

export function parseRosterCsv(input: string, opts: { defaultDial?: string; requireRoll?: boolean } = {}): RosterParseResult {
  const defaultDial = opts.defaultDial ?? '+91';
  const requireRoll = opts.requireRoll ?? true;
  const text = input.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(text);
  const table = splitDelimited(text, delimiter);
  const empty: RosterParseResult = { rows: [], errors: [], hadHeader: false, columns: { roll: -1, name: -1, email: -1, phone: -1 }, delimiter };
  if (table.length === 0) return empty;

  // Header detection: some cell matches a known alias and no cell looks like data.
  const first = table[0].cells.map((c) => c.trim());
  const cols: RosterColumns = { roll: -1, name: -1, email: -1, phone: -1 };
  let recognised = 0;
  first.forEach((cell, i) => {
    const sq = squash(cell);
    (Object.keys(HEADER_ALIASES) as (keyof RosterColumns)[]).forEach((k) => {
      if (cols[k] === -1 && HEADER_ALIASES[k].includes(sq)) {
        cols[k] = i;
        recognised++;
      }
    });
  });
  const hadHeader = recognised > 0 && !first.some((c) => looksEmail(c) || looksPhone(c));
  let columns = cols;
  let dataRows = table;
  if (hadHeader) dataRows = table.slice(1);
  else columns = inferColumns(table.map((r) => r.cells));

  const result: RosterParseResult = { rows: [], errors: [], hadHeader, columns, delimiter };
  const seen = { roll: new Map<string, number>(), email: new Map<string, number>(), phone: new Map<string, number>() };
  const cell = (cells: string[], i: number) => (i >= 0 ? (cells[i] ?? '').trim() : '');

  for (const { cells, line } of dataRows) {
    const raw = cells.join(delimiter === '\t' ? '\t' : delimiter);
    if (result.rows.length >= MAX_ROSTER_ROWS) {
      result.errors.push({ line, reason: `Only the first ${MAX_ROSTER_ROWS} students can be imported at once`, raw });
      continue;
    }
    const roll = cell(cells, columns.roll).replace(/\s+/g, ' ');
    const name = cell(cells, columns.name).replace(/\s+/g, ' ');
    const emailRaw = cell(cells, columns.email);
    const phoneRaw = cell(cells, columns.phone);
    const err = (reason: string) => result.errors.push({ line, reason, raw });

    if (!name) { err('Name is missing'); continue; }
    if (requireRoll && !roll) { err('Roll number is missing'); continue; }
    const email = emailRaw ? normalizeEmail(emailRaw) : null;
    const phone = phoneRaw ? normalizePhone(phoneRaw, defaultDial) : null;
    if (emailRaw && !email) { err(`Invalid email "${emailRaw}"`); continue; }
    if (phoneRaw && !phone) { err(`Invalid phone number "${phoneRaw}"`); continue; }
    if (!email && !phone) { err('Add an email or a phone number'); continue; }

    const dup =
      (roll && seen.roll.get(roll.toLowerCase())) || (email && seen.email.get(email)) || (phone && seen.phone.get(phone)) || 0;
    if (dup) { err(`Duplicate of line ${dup}`); continue; }
    if (roll) seen.roll.set(roll.toLowerCase(), line);
    if (email) seen.email.set(email, line);
    if (phone) seen.phone.set(phone, line);
    result.rows.push({ roll_no: roll || null, full_name: name, email, phone, line });
  }
  return result;
}

/** Strip the `line` bookkeeping before sending to the `roster_import` RPC. */
export function rosterRowsForRpc(rows: (RosterRow & { line?: number })[]): RosterRow[] {
  return rows.map(({ roll_no, full_name, email, phone }) => ({ roll_no, full_name, email, phone }));
}
