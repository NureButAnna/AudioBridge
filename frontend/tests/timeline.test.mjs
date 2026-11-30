import assert from 'node:assert/strict';
import test from 'node:test';
import ts from 'typescript';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../src/lib/timeline.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: {module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022} });
const module = {exports:{}};
vm.runInNewContext(outputText, {module, exports:module.exports});
const {formatTimeMs,parseTimeMs,validateTimeline} = module.exports;
test('parse and format timestamp round trip',()=>{
  assert.equal(formatTimeMs(3_723_045),'01:02:03.045');
  assert.equal(parseTimeMs('01:02:03.045'),3_723_045);
  assert.equal(parseTimeMs('02:03,5'),123_500);
  assert.equal(parseTimeMs('02:99.123'),null);
  assert.equal(parseTimeMs('-02:00'),null);
});
test('timeline rejects overlaps, empties and out-of-duration',()=>{
  const values=[{start_time_ms:0,end_time_ms:1500,text:'Hello'}, {start_time_ms:1600,end_time_ms:2800,text:'Світ'}];
  assert.equal(validateTimeline(values,3),null);
  assert.match(validateTimeline([...values.slice(0,1),{...values[1],start_time_ms:1400}],3),/перетинається/);
  assert.match(validateTimeline([{...values[0],text:' '}],3),/порожнім/);
  assert.match(validateTimeline([{...values[0],end_time_ms:5000}],3),/тривалість/);
});
