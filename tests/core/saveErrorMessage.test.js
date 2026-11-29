import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { saveErrorMessage } from '../../src/ui/saveErrorMessage.js';
import { ProvenanceError } from '../../src/excel/errors.js';
import { prepareProvenance } from '../../src/excel/provenance.js';
import { analyze } from '../../src/core/analyze.js';
import { loadSample, toList } from '../helpers/fixture.js';
import { TOOL_VERSION } from '../../src/version.js';

test('실제 출처 재검증 실패의 한국어 원인을 저장 안내에 유지한다', async () => {
  const files = toList(loadSample()), analysis = analyze(files);
  files[0] = { ...files[0], bytes: new Uint8Array() };
  await assert.rejects(prepareProvenance(files, analysis, analysis.result, undefined, 'SYNTH 확인자'), error => {
    assert.ok(error instanceof ProvenanceError);
    assert.match(saveErrorMessage(error), /CSV가 바뀌었습니다/);
    return true;
  });
});
test('알 수 없는 오류 원문은 화면에 노출하지 않는다', () => {
  assert.doesNotMatch(saveErrorMessage(new Error('SYNTH internal path')), /SYNTH/);
  assert.match(saveErrorMessage(new DOMException('denied', 'NotAllowedError')), /권한/);
});
test('출처 버전 상수는 패키지 버전과 일치한다', () => {
  assert.equal(TOOL_VERSION, JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url))).version);
});
