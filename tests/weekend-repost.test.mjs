import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mock } from 'node:test';
import vm from 'node:vm';
import { REPOST_TIME_ZONE, isRepostWeekend, isWeekendReportDay } from '../src/repost-schedule.js';
import { buildDailyReport, summarize } from '../src/worker.js';
import { evaluateClientReport } from '../src/client-report-gate.js';
import worker from '../src/index.js';
import { loadPage, extractFunction } from './linkedin-postcard.test.mjs';

const listener = { addListener() {} };
const storage = {};
const chrome = {
  runtime: { getManifest: () => ({version: '1.2.35'}), onInstalled: listener, onStartup: listener, onMessage: listener },
  alarms: {onAlarm: listener},
  storage:{local:{get: async () => storage, set: async x => Object.assign(storage, x)}}
};
const ctx = vm.createContext({ chrome, Date, Intl, console:{log(){}}, fetch:()=>assert.fail('weekend must not call any backend or LinkedIn'), crypto:globalThis.crypto });
vm.runInContext(readFileSync(new URL('../chrome-extension/sync-core.js', import.meta.url), 'utf8'), ctx);
for (const [ts, weekend] of [
  ['2026-11-28T04:59:59Z', false], ['2026-11-28T05:00:00Z', true],
  ['2026-11-30T04:59:59Z', true], ['2026-11-30T05:00:00Z', false],
  ['2026-07-18T03:59:59Z', false], ['2026-07-18T04:00:00Z', true],
  ['2026-07-20T03:59:59Z', true], ['2026-07-20T04:00:00Z', false],
  ['2026-03-09T03:59:59Z', true], ['2026-03-09T04:00:00Z', false]
]) {
  assert.equal(isRepostWeekend(new Date(ts)), weekend, ts);
  assert.equal(vm.runInContext(`isRepostWeekend(REPOST_TIME_ZONE, new Date('${ts}'))`, ctx), weekend, ts);
}
assert.equal(isWeekendReportDay('2026-11-28'), true);
assert.equal(isWeekendReportDay('2026-11-27'), false);
mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-29T16:00:00Z') });
ctx.Date = Date;
try {
  for (const trigger of ['scheduled','automatic-retry','manual','server-command']) {
    const result = await vm.runInContext(`runFullSync({trigger:'${trigger}'})`, ctx);
    assert.equal(result.status, 'weekend-paused');
    assert.equal(result.trigger, trigger);
    assert.match(result.detail, /resumes on Monday/);
  }
  assert.equal(storage.lastSyncResult, undefined, 'pause must not erase the last actual run');

  const env = { DB: { prepare(sql) {
    assert.match(sql, /FROM extension_tokens/);
    return {bind: () => ({first: async()=>({id:20,team_id:1})})};
  } } };
  for (const version of ['1.2.31', '1.2.34', '1.2.35']) {
    const res = await worker.fetch(new Request('https://nexashare.com/api/extension/deliveries/processing',{
      method:'POST', headers:{Authorization:'Bearer fixture','X-NexaShare-Extension-Version':version},
      body:JSON.stringify({postUrl:'https://www.linkedin.com/feed/update/urn:li:activity:7515313026304987136/'})
    }),env);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), {success:true,acquired:false,reason:'weekend_paused'});
  }
  const thoughts = await worker.fetch(new Request('https://nexashare.com/api/extension/repost-thoughts/submit',{
    method:'POST', headers:{Authorization:'Bearer fixture'},body:JSON.stringify({id:1})
  }),env);
  assert.equal(thoughts.status,409);
  assert.equal((await thoughts.json()).reason,'weekend_paused');

  // A permitted Friday request that crosses midnight must not publish its final click.
  const page=loadPage('<main><article><button id="repost" aria-label="Repost">Repost</button></article><div id="menu" hidden><button id="direct">Repost instantly</button></div></main>');
  const by=id=>page.document.byId(id);
  by('repost').onClick=()=>by('menu').removeAttribute('hidden');
  const click = new Function('document','getComputedStyle','setTimeout',extractFunction('clickAndConfirmRepost')+'\nreturn clickAndConfirmRepost')
    (page.document,n=>({display:n.hiddenInTree?'none':'block',visibility:'visible'}),resolve=>resolve());
  assert.equal((await click(REPOST_TIME_ZONE)).weekendPaused,true);
  assert.equal(by('direct').clicked,undefined);
} finally { mock.timers.reset(); }

const weekend={weekendPaused:true,reportDate:'2026-11-28',now:new Date('2026-11-29T06:00:00Z'),ranYesterday:false,extensionVersion:'1.2.35'};
const report=buildDailyReport({name:'Fixture'},[],[],weekend);
assert.match(report.text,/Status: Paused/);
assert.match(report.html,/Reposting is paused on weekends/);
assert.doesNotMatch(report.text,/ALARM|Check the computer/);
assert.match(report.subject,/^NexaShare by Gershon\.AI - .+ - Daily report 2026-11-28 - (.+ · )?Fixture · /);
assert.equal(report.to,'report@gershonconsulting.com');
assert.equal(evaluateClientReport([],summarize([]),weekend).hold,false);
const failures=[{status:'failed',detail:'LinkedIn login required',company_name:'Fixture',original_post_url:'https://www.linkedin.com/company/fixture/'}];
assert.equal(evaluateClientReport(failures,summarize(failures),weekend).hold,true,'pause must not hide actual failures');
assert.doesNotMatch(buildDailyReport({name:'Fixture'},failures,[],weekend).text,/Status: Paused/);
console.log('Weekend repost guards passed: DST, all triggers, old/new reservations, thoughts arming, final click, and neutral daily reports.');
