import { configToText, parseConfigInput } from '@/lib/api/admin-pure';

describe('admin config parsing', () => {
  test('numbers, booleans and json', () => {
    expect(parseConfigInput('7')).toBe(7);
    expect(parseConfigInput('true')).toBe(true);
    expect(parseConfigInput('["a","b"]')).toEqual(['a', 'b']);
  });
  test('plain strings stay strings', () => {
    expect(parseConfigInput('91')).toBe(91);
    expect(parseConfigInput('hello')).toBe('hello');
    expect(parseConfigInput('  ')).toBe('');
  });
  test('configToText', () => {
    expect(configToText('abc')).toBe('abc');
    expect(configToText(5)).toBe('5');
    expect(configToText([1])).toBe('[1]');
  });
});
