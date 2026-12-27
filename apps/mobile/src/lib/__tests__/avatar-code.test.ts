import { AVATAR_STYLE_CODES, encodeAvatar, pastelForSeed, parseAvatar, randomAvatarSeed } from '@/lib/avatar-code';

describe('avatar code', () => {
  it('round-trips db:<style>:<seed>', () => {
    const code = encodeAvatar('lo', 'sunny');
    expect(code).toBe('db:lo:sunny');
    expect(parseAvatar(code)).toEqual({ style: 'lo', seed: 'sunny' });
  });
  it('keeps codes short and clean', () => {
    expect(encodeAvatar('mi', 'a-very long seed!!!').length).toBeLessThanOrEqual(16);
  });
  it('rejects unknown styles, legacy values and null', () => {
    expect(parseAvatar('db:zz:seed')).toBeNull();
    expect(parseAvatar('smile')).toBeNull();
    expect(parseAvatar(null)).toBeNull();
    expect(parseAvatar('db:lo:')).toBeNull();
  });
  it('every style code parses', () => {
    for (const s of AVATAR_STYLE_CODES) expect(parseAvatar(`db:${s}:x1`)?.style).toBe(s);
  });
  it('pastel is deterministic and hex', () => {
    expect(pastelForSeed('abc')).toBe(pastelForSeed('abc'));
    expect(pastelForSeed('abc')).toMatch(/^[0-9a-f]{6}$/);
    expect(randomAvatarSeed().length).toBeGreaterThan(3);
  });
});
