import { webAuthRedirect } from '../auth-redirect';

describe('webAuthRedirect', () => {
  it('keeps the hosting sub-path', () => {
    expect(webAuthRedirect('https://sidharth974.github.io', '/turnin/app')).toBe('https://sidharth974.github.io/turnin/app/auth-callback');
  });
  it('works at the origin root and tolerates slashes', () => {
    expect(webAuthRedirect('http://localhost:8081', undefined)).toBe('http://localhost:8081/auth-callback');
    expect(webAuthRedirect('http://localhost:8081/', '')).toBe('http://localhost:8081/auth-callback');
    expect(webAuthRedirect('https://x.dev', 'app/')).toBe('https://x.dev/app/auth-callback');
  });
});
