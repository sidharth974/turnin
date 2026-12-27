import test from 'node:test';
import assert from 'node:assert/strict';
import { compareOutput } from '../compare.ts';

test('exact: only CRLF normalisation', () => {
  assert.equal(compareOutput('a\r\nb\n', 'a\nb\n', 'exact'), true);
  assert.equal(compareOutput('a\nb', 'a\nb\n', 'exact'), false);
  assert.equal(compareOutput('a \n', 'a\n', 'exact'), false);
});
test('trim: trailing whitespace and blank lines ignored, inner spacing is not', () => {
  assert.equal(compareOutput('a  \nb\n\n\n', 'a\nb', 'trim'), true);
  assert.equal(compareOutput('\n\na\nb', 'a\nb\n', 'trim'), true);
  assert.equal(compareOutput('a b', 'a  b', 'trim'), false);
  assert.equal(compareOutput('a\n\nb', 'a\nb', 'trim'), false);
});
test('tokens: any whitespace between tokens', () => {
  assert.equal(compareOutput('1  2\n3', '1 2 3', 'tokens'), true);
  assert.equal(compareOutput('1 2', '1 2 3', 'tokens'), false);
  assert.equal(compareOutput('1 2 4', '1 2 3', 'tokens'), false);
  assert.equal(compareOutput('', '  \n', 'tokens'), true);
  assert.equal(compareOutput('Hello', 'hello', 'tokens'), false);
});
