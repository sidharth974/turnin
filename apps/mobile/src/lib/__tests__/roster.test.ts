import { normalizeEmail, normalizePhone, parseRosterCsv, rosterRowsForRpc, splitDelimited } from '@/lib/roster';

describe('normalizeEmail', () => {
  it('lowercases and trims', () => expect(normalizeEmail('  Ada.L@College.EDU ')).toBe('ada.l@college.edu'));
  it('strips mailto', () => expect(normalizeEmail('mailto:a@b.co')).toBe('a@b.co'));
  it('rejects junk', () => {
    expect(normalizeEmail('nope')).toBeNull();
    expect(normalizeEmail('a@b')).toBeNull();
    expect(normalizeEmail('a b@c.com')).toBeNull();
    expect(normalizeEmail('')).toBeNull();
    expect(normalizeEmail(null)).toBeNull();
  });
});

describe('normalizePhone', () => {
  it('keeps E.164 numbers', () => expect(normalizePhone('+91 98765-43210')).toBe('+919876543210'));
  it('adds the default country code', () => {
    expect(normalizePhone('9876543210')).toBe('+919876543210');
    expect(normalizePhone('09876543210')).toBe('+919876543210');
    expect(normalizePhone('(555) 123-4567', '+1')).toBe('+15551234567');
  });
  it('accepts a number that already starts with the country code', () => expect(normalizePhone('919876543210')).toBe('+919876543210'));
  it('converts 00 prefix', () => expect(normalizePhone('0044 7911 123456')).toBe('+447911123456'));
  it('rejects bad input', () => {
    expect(normalizePhone('12345')).toBeNull();
    expect(normalizePhone('abc')).toBeNull();
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone('+0123456789')).toBeNull();
    expect(normalizePhone('+1234567890123456')).toBeNull();
  });
});

describe('splitDelimited', () => {
  it('handles quotes, escaped quotes and embedded newlines', () => {
    const rows = splitDelimited('a,"b,c","say ""hi"""\n"x\ny",z,w', ',');
    expect(rows[0].cells).toEqual(['a', 'b,c', 'say "hi"']);
    expect(rows[1].cells).toEqual(['x\ny', 'z', 'w']);
  });
});

describe('parseRosterCsv', () => {
  it('parses a header row in any column order', () => {
    const r = parseRosterCsv('Email,Mobile,Name,Roll No\nada@c.edu,98765 43210,Ada Lovelace,CS001\ngrace@c.edu,,Grace Hopper,CS002');
    expect(r.hadHeader).toBe(true);
    expect(r.errors).toEqual([]);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ roll_no: 'CS001', full_name: 'Ada Lovelace', email: 'ada@c.edu', phone: '+919876543210' });
    expect(r.rows[1]).toMatchObject({ roll_no: 'CS002', email: 'grace@c.edu', phone: null });
  });

  it('strips a BOM and handles CRLF', () => {
    const r = parseRosterCsv('\uFEFFroll,name,email\r\n1,A B,a@b.co\r\n2,C D,c@d.co\r\n');
    expect(r.rows.map((x) => x.roll_no)).toEqual(['1', '2']);
  });

  it('detects semicolons', () => {
    const r = parseRosterCsv('roll;name;phone\n7;Sam Lee;+14155550123');
    expect(r.delimiter).toBe(';');
    expect(r.rows[0]).toMatchObject({ roll_no: '7', full_name: 'Sam Lee', phone: '+14155550123' });
  });

  it('handles Excel-pasted TSV', () => {
    const r = parseRosterCsv('Roll Number\tStudent Name\tEmail ID\n21CS01\tRavi Kumar\travi@x.edu\n21CS02\tMeena Rao\tmeena@x.edu');
    expect(r.delimiter).toBe('\t');
    expect(r.rows).toHaveLength(2);
    expect(r.rows[1].email).toBe('meena@x.edu');
  });

  it('handles quoted names with commas', () => {
    const r = parseRosterCsv('roll,name,email\n1,"Lovelace, Ada",ada@c.edu');
    expect(r.rows[0].full_name).toBe('Lovelace, Ada');
  });

  it('infers columns when there is no header', () => {
    const r = parseRosterCsv('21CS01,Ravi Kumar,ravi@x.edu,9876543210\n21CS02,Meena Rao,meena@x.edu,9123456789');
    expect(r.hadHeader).toBe(false);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ roll_no: '21CS01', full_name: 'Ravi Kumar', email: 'ravi@x.edu', phone: '+919876543210' });
  });

  it('reports per-row validation errors with line numbers', () => {
    const r = parseRosterCsv('roll,name,email,phone\n1,Ok One,ok@x.edu,\n2,,b@x.edu,\n3,Bad Mail,not-an-email,\n4,No Contact,,\n5,Bad Phone,,12\n,No Roll,r@x.edu,\n1,Dup Roll,dup@x.edu,');
    expect(r.rows.map((x) => x.roll_no)).toEqual(['1']);
    expect(r.errors.map((e) => [e.line, e.reason])).toEqual([
      [3, 'Name is missing'],
      [4, 'Invalid email "not-an-email"'],
      [5, 'Add an email or a phone number'],
      [6, 'Invalid phone number "12"'],
      [7, 'Roll number is missing'],
      [8, 'Duplicate of line 2'],
    ]);
  });

  it('flags duplicate emails and phones inside the file', () => {
    const r = parseRosterCsv('roll,name,email,phone\n1,A B,a@x.edu,9876543210\n2,C D,a@x.edu,\n3,E F,,9876543210');
    expect(r.rows).toHaveLength(1);
    expect(r.errors).toHaveLength(2);
  });

  it('can allow rows without roll numbers', () => {
    const r = parseRosterCsv('name,email\nA B,a@x.edu', { requireRoll: false });
    expect(r.rows[0].roll_no).toBeNull();
  });

  it('returns nothing for empty input and caps at 2000 rows', () => {
    expect(parseRosterCsv('  \n ').rows).toEqual([]);
    const big = ['roll,name,email', ...Array.from({ length: 2005 }, (_, i) => `${i},Name ${i},u${i}@x.edu`)].join('\n');
    const r = parseRosterCsv(big);
    expect(r.rows).toHaveLength(2000);
    expect(r.errors).toHaveLength(5);
  });

  it('strips bookkeeping for the RPC', () => {
    const r = parseRosterCsv('roll,name,email\n1,A B,a@x.edu');
    expect(Object.keys(rosterRowsForRpc(r.rows)[0]).sort()).toEqual(['email', 'full_name', 'phone', 'roll_no']);
  });
});
