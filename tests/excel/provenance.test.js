import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { analyze } from '../../src/core/analyze.js';
import { buildXlsx, checkTemplate } from '../../src/excel/buildXlsx.js';
import { prepareProvenance } from '../../src/excel/provenance.js';
import { loadSample, toList, SYNTHETIC_TEMPLATE_PATH } from '../helpers/fixture.js';
import { openXlsx } from '../helpers/xlsx.js';
import config from '../../src/config.js';
import JSZip from 'jszip';
import { parseXml } from '../../src/excel/sheetXml.js';

const template = fs.readFileSync(SYNTHETIC_TEMPLATE_PATH);
const stamp = '2026-11-26T12:00:00+09:00';
for (const set of ['set_a', 'set_b']) {
  test(`${set}: 원본 6개 해시·raw·확인 이력과 차트 제목을 출력한다`, async () => {
    const files = toList(loadSample(set));
    const analysis = analyze(files);
    const before = files.map(f => createHash('sha256').update(f.bytes).digest('hex'));
    const { bytes } = await buildXlsx(template, analysis.result, analysis.summaries, {}, config, { files, analysis, confirmedAt: stamp, confirmedBy: 'SYNTH 확인자' });
    const book = await openXlsx(bytes);
    assert.deepEqual(book.sheetNames, [...config.sheetNames, '출처']);
    const source = book.sheets['출처'];
    Object.values(analysis.slots).forEach((slot, i) => {
      assert.equal(source.cell(`A${i + 2}`), files[slot.fileIndex].name);
      assert.equal(source.cell(`B${i + 2}`), before[slot.fileIndex]);
      assert.equal(source.cell(`K${i + 2}`), stamp);
      assert.equal(source.cell(`L${i + 2}`), analysis.result.equipment.receipt_no);
    });
    assert.equal(book.sheets[config.sheetNames[0]].cell('I21'), analysis.result.repeatability.value_pct);
    assert.equal(book.sheets[config.sheetNames[0]].cell('I30'), analysis.result.linearity.value_pct);
    const chart = parseXml(await book.read('xl/charts/chart1.xml'));
    const title = chart.getElementsByTagName('c:title')[0];
    assert.equal(title.getElementsByTagName('c:f')[0].textContent, "'일반사항'!$C$35:$C$36");
    assert.equal(title.getElementsByTagName('c:ptCount')[0].getAttribute('val'), '2');
    assert.deepEqual([...title.getElementsByTagName('c:v')].map(n => n.textContent), [analysis.result.sensitivity.velocity_30.toFixed(2), 'm/s']);
    assert.equal(book.sheets[config.sheetNames[0]].cell('C36'), 'm/s');
    assert.equal(book.sheets[config.sheetNames[4]].cell('M14'), '1');
    assert.equal(book.sheets[config.sheetNames[4]].cell('AJ14'), '1');
    assert.equal(book.sheets[config.sheetNames[5]].cell('M14'), '1');
    assert.deepEqual(files.map(f => createHash('sha256').update(f.bytes).digest('hex')), before);
    // 결과를 다음 양식으로 선택해도 출처 시트가 중복되지 않는다.
    const again = await buildXlsx(bytes, analysis.result, analysis.summaries, {}, config, { files, analysis, confirmedAt: stamp, confirmedBy: 'SYNTH 확인자' });
    assert.equal((await openXlsx(again.bytes)).sheetNames.filter(n => n === '출처').length, 1);
  });
}

test('수동 배정과 수정한 접수번호를 원본 정보와 함께 기록한다', async () => {
  const files = toList(loadSample());
  const analysis = analyze(files, { assignment: { rep_summary: 0 } });
  const result = { ...analysis.result, equipment: { ...analysis.result.equipment, receipt_no: '26-000001-01-1', company: 'SYNTH-CORRECTED' } };
  const { bytes } = await buildXlsx(template, result, analysis.summaries, {}, config, { files, analysis, confirmedAt: stamp, confirmedBy: 'SYNTH 확인자' });
  const sheet = (await openXlsx(bytes)).sheets['출처'];
  assert.equal(sheet.cell('E2'), '수동');
  assert.equal(sheet.cell('L2'), '26-000001-01-1');
  assert.equal(sheet.cell('M2'), 'SYNTH-CORRECTED');
  assert.equal(sheet.cell('N2'), analysis.result.equipment.receipt_no);
});

test('확인한 뒤 입력 바이트나 계산 결과가 바뀌면 출처 생성을 거부한다', async () => {
  const files = toList(loadSample());
  const analysis = analyze(files);
  const bad = files.map(f => ({ ...f, bytes: f.bytes.slice() }));
  bad[0].bytes.fill(0);
  await assert.rejects(prepareProvenance(bad, analysis, analysis.result, stamp, 'SYNTH 확인자'), /바뀌었습니다/);
  const wrong = { ...analysis.result, sensitivity: { ...analysis.result.sensitivity, value_pct: 999 } };
  await assert.rejects(prepareProvenance(files, analysis, wrong, stamp, 'SYNTH 확인자'), /다릅니다/);
});

test('추가 후보 7개 중 사용한 6개만 출처·원본에 기록한다', async () => {
  for (const manual of [false, true]) {
    const selected = toList(loadSample());
    selected.push(manual ? { ...selected[0], name: 'SYNTH-selected-seventh.csv' } : { name: 'SYNTH-ignored.csv', bytes: new TextEncoder().encode('SYNTH ignored') });
    const analysis = analyze(selected, manual ? { assignment: { rep_summary: 6 } } : {});
    assert.ok(analysis.result);
    const { bytes } = await buildXlsx(template, analysis.result, analysis.summaries, {}, config, { files: selected, analysis, confirmedAt: stamp, confirmedBy: 'SYNTH 확인자' });
    const book = await openXlsx(bytes), provenance = book.sheets['출처'];
    assert.equal(provenance.cell('A2'), manual ? selected[6].name : selected[0].name);
    assert.equal(provenance.cell('A8'), null);
    assert.equal(provenance.cell('B2'), createHash('sha256').update(selected[manual ? 6 : 0].bytes).digest('hex'));
  }
});

test('접두사가 있는 workbook·관계 XML에서도 출처를 만들고 재사용한다', async () => {
  const zip = await JSZip.loadAsync(template);
  for (const [part, prefix, names, ns] of [
    ['xl/workbook.xml', 'x', 'workbook|workbookPr|sheets|sheet', 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'],
    ['xl/_rels/workbook.xml.rels', 'p', 'Relationships|Relationship', 'http://schemas.openxmlformats.org/package/2006/relationships'],
  ]) {
    const xml = (await zip.file(part).async('string'))
      .replace(new RegExp(`(<[/]?)(${names})(?=[\\s/>])`, 'g'), `$1${prefix}:$2`)
      .replace(new RegExp(`<${prefix}:([^ >]+)`), `<${prefix}:$1 xmlns:${prefix}="${ns}"`);
    zip.file(part, xml);
  }
  const files = toList(loadSample()), analysis = analyze(files);
  let bytes = await zip.generateAsync({ type: 'uint8array' });
  for (let i = 0; i < 2; i++) {
    ({ bytes } = await buildXlsx(bytes, analysis.result, analysis.summaries, {}, config, { files, analysis, confirmedAt: stamp, confirmedBy: 'SYNTH 확인자' }));
    const book = await JSZip.loadAsync(bytes);
    const wb = parseXml(await book.file('xl/workbook.xml').async('string'));
    const sheets = [...wb.getElementsByTagNameNS('*', 'sheet')];
    assert.equal(sheets.filter(s => s.getAttribute('name') === '출처').length, 1);
    assert.equal(sheets.length, 7);
    const rels = parseXml(await book.file('xl/_rels/workbook.xml.rels').async('string'));
    assert.equal([...rels.getElementsByTagNameNS('*', 'Relationship')].filter(r => r.getAttribute('Id') === sheets.at(-1).getAttribute('r:id')).length, 1);
  }
});

test('확인자 누락·비정상 입력은 출처 생성을 거부한다', async () => {
  const files = toList(loadSample()), analysis = analyze(files);
  for (const confirmedBy of [undefined, '', ' ', 'SYNTH\u202e', '가'.repeat(81)]) {
    await assert.rejects(buildXlsx(template, analysis.result, analysis.summaries, {}, config, { files, analysis, confirmedAt: stamp, confirmedBy }), /확인자|확인한 사람/);
  }
});
test('확인자는 기존 열 뒤 R열에 리터럴로 쓰고 기록 방식·시각을 함께 남긴다', async () => {
  const files = toList(loadSample()), analysis = analyze(files), confirmedBy = '=SYNTH("test")';
  const { bytes } = await buildXlsx(template, analysis.result, analysis.summaries, {}, config, { files, analysis, confirmedAt: stamp, confirmedBy });
  const book = await openXlsx(bytes), source = book.sheets['출처'];
  assert.equal(source.cell('R1'), '확인자'); assert.equal(source.cell('S1'), '확인자 기록 방식');
  for (let row = 2; row <= 7; row++) {
    assert.equal(source.cell(`R${row}`), confirmedBy);
    assert.equal(source.cell(`S${row}`), '직접 입력 (신원 인증 없음)');
    assert.equal(source.cell(`K${row}`), stamp);
  }
  const zip = await JSZip.loadAsync(bytes);
  const doc = parseXml(await zip.file('xl/worksheets/provenance1.xml').async('string'));
  const cell = [...doc.getElementsByTagName('c')].find(c => c.getAttribute('r') === 'R2');
  assert.equal(cell.getAttribute('t'), 'inlineStr'); assert.equal(cell.getElementsByTagName('f').length, 0);
  assert.equal((await checkTemplate(template)).cacheable, true);
  assert.equal((await checkTemplate(bytes)).cacheable, false);
  await assert.rejects(buildXlsx(bytes, analysis.result, analysis.summaries), /현재 CSV와 확인자 정보/);
});
test('결과를 새 양식으로 사용해도 이전 확인자를 현재 출처에 재사용하지 않는다', async () => {
  const files = toList(loadSample()), analysis = analyze(files);
  const source = { files, analysis, confirmedAt: stamp, confirmedBy: 'SYNTH-OLD' };
  const first = await buildXlsx(template, analysis.result, analysis.summaries, {}, config, source);
  const second = await buildXlsx(first.bytes, analysis.result, analysis.summaries, {}, config, { ...source, confirmedBy: 'SYNTH-NEW' });
  const sheet = (await openXlsx(second.bytes)).sheets['출처'];
  assert.equal(sheet.cell('R2'), 'SYNTH-NEW');
});

test('동시에 만든 결과의 확인자는 섞이지 않고 원본·해시·차트는 변하지 않는다', async () => {
  const files = toList(loadSample()), analysis = analyze(files);
  const before = files.map(f => createHash('sha256').update(f.bytes).digest('hex'));
  const actors = ['SYNTH-A', 'SYNTH-B'];
  const outputs = await Promise.all(actors.map(confirmedBy => buildXlsx(template, analysis.result, analysis.summaries, {}, config, { files, analysis, confirmedAt: stamp, confirmedBy })));
  const books = await Promise.all(outputs.map(({ bytes }) => openXlsx(bytes)));
  for (const [i, book] of books.entries()) {
    Object.values(analysis.slots).forEach((slot, j) => {
      assert.equal(book.sheets['출처'].cell(`R${j + 2}`), actors[i]);
      assert.equal(book.sheets['출처'].cell(`B${j + 2}`), before[slot.fileIndex]);
    });
  }
  for (const name of config.sheetNames) assert.equal(await books[0].read(books[0].sheetPaths[name]), await books[1].read(books[1].sheetPaths[name]));
  for (const part of ['xl/charts/chart1.xml', 'xl/charts/chart2.xml']) assert.equal(await books[0].read(part), await books[1].read(part));
  assert.deepEqual(files.map(f => createHash('sha256').update(f.bytes).digest('hex')), before);
});

test('수식·XML 특수문자와 80자 확인자는 출처 전체 행에서 안전하게 왕복한다', async () => {
  const files = toList(loadSample()), analysis = analyze(files);
  for (const confirmedBy of ['=HYPERLINK("https://example.invalid/","<SYNTH & test>")', '😀'.repeat(80), '\u1100\u1161'.repeat(80)]) {
    const { bytes } = await buildXlsx(template, analysis.result, analysis.summaries, {}, config, { files, analysis, confirmedAt: stamp, confirmedBy });
    const book = await openXlsx(bytes), sheet = book.sheets['출처'];
    for (let row = 2; row <= 7; row++) assert.equal(sheet.cell(`R${row}`), confirmedBy.normalize('NFC'));
    const zip = await JSZip.loadAsync(bytes), doc = parseXml(await zip.file('xl/worksheets/provenance1.xml').async('string'));
    for (const cell of [...doc.getElementsByTagNameNS('*', 'c')].filter(c => /^R[2-7]$/.test(c.getAttribute('r')))) {
      assert.equal(cell.getAttribute('t'), 'inlineStr');
      assert.equal(cell.getElementsByTagNameNS('*', 'f').length, 0);
    }
  }
});
