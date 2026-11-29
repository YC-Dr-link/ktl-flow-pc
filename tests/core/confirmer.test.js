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

test('조합형 한글은 정규화한 길이로, 보조 평면 문자는 코드 포인트로 센다', () => {
  const decomposed = '\u1100\u1161'.repeat(80);
  assert.equal(confirmerError(decomposed), '');
  assert.equal(confirmerValue(decomposed), '가'.repeat(80));
  assert.equal(confirmerError('😀'.repeat(80)), '');
  assert.ok(confirmerError('😀'.repeat(81)));
});

test('ASCII·C1 제어 문자와 앞뒤 방향 제어도 공백 제거로 숨기지 않는다', () => {
  const codes = [...Array.from({ length: 32 }, (_, i) => i), ...Array.from({ length: 33 }, (_, i) => i + 127), 0x200b, 0x200e, 0x202e, 0x2066, 0xfeff];
  for (const code of codes) {
    const char = String.fromCodePoint(code);
    assert.ok(confirmerError(char + 'SYNTH'), `prefix U+${code.toString(16)}`);
    assert.ok(confirmerError('SYNTH' + char), `suffix U+${code.toString(16)}`);
  }
});

test('Unicode 공백만 있는 값은 거부하고 정상 식별값 안의 공백은 보존한다', () => {
  for (const value of ['\u00a0', '\u3000', '\u2028\u2029']) assert.ok(confirmerError(value));
  assert.equal(confirmerError('  SYNTH USER-01  '), '');
  assert.equal(confirmerValue('  SYNTH USER-01  '), 'SYNTH USER-01');
});

test('확인자 검사와 정규화는 다른 호출의 값에 영향을 주지 않는다', () => {
  for (const value of ['SYNTH-A', 'SYNTH\u200b', 'SYNTH-B', 'SYNTH-A']) {
    assert.equal(confirmerValue(value), value);
    assert.equal(Boolean(confirmerError(value)), value.includes('\u200b'));
  }
});
