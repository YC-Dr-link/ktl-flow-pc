import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confirmerValue, confirmerError } from '../../src/core/confirmer.js';

test('빈 확인자·공백·비문자열은 거부한다', () => {
  for (const value of ['', '   ', undefined, null, 123]) assert.ok(confirmerError(value));
});
test('확인자 앞뒤 공백과 Unicode 정규화를 처리한다', () => {
  assert.equal(confirmerValue('  SYNTH 확인자  '), 'SYNTH 확인자');
  assert.equal(confirmerValue('\u1100\u1161'), '가');
  assert.equal(confirmerError('SYNTH-USER-01'), '');
});
test('제어·방향 제어·보이지 않는 문자·깨진 surrogate는 거부한다', () => {
  for (const char of ['\n', '\t', '\u0000', '\u200b', '\u202e', '\ud800', '\uffff']) assert.ok(confirmerError('SYNTH' + char));
});
test('확인자 길이를 글자 단위로 제한한다', () => {
  assert.equal(confirmerError('가'.repeat(80)), '');
  assert.ok(confirmerError('가'.repeat(81)));
});
