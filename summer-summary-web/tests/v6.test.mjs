// v6 단위 테스트: 메뉴(탭) 설정 정규화 · 홈 위젯 정규화 · 금액 축약 · 흐름요약의 출금처→입금처 · 저축 구분 · 설정 소분류
// src/js6_more.js를 작은 가짜 브라우저 환경에서 실행해 순수 함수만 확인한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../src/js6_more.js', import.meta.url), 'utf8');

function load(state = {}) {
  const noop = () => {};
  const ctx = {
    console,
    NAVI: Object.fromEntries(['home', 'income', 'expense', 'savings', 'assets', 'welfare', 'cards', 'assistant', 'guide', 'setup'].map((k) => [k, { e: '·', n: k, l: '' }])),
    LI: (d) => d, HT: {}, ui: {}, PAGES: {},
    S: { nav: null, ui: { icons: 'emoji', amt: 'full' }, pays: [], cats: { sav: [], var: [], fix: [], in: [] }, invAccts: [], ...state },
    document: { addEventListener: noop, querySelector: () => null, querySelectorAll: () => [] },
    $: () => null, $$: () => [], esc: (s) => String(s), won: (n) => Math.round(n).toLocaleString('ko-KR') + '원',
    acctName: (id) => ({ b1: '생활비 통장', b2: '비상금 통장' })[id] || '', catOf: (t, id) => ({ c1: { name: '월급' }, v1: { name: '식비' } })[id] || { name: '' },
    payOf: () => ({ name: '' }), fmtN: (n) => Number(n).toLocaleString('ko-KR'), normQ: (s) => String(s || '').toLowerCase().replace(/\s+/g, ''),
  };
  vm.createContext(ctx);
  // const 선언은 컨텍스트 속성이 되지 않으므로 필요한 이름을 globalThis로 꺼낸다
  vm.runInContext(SRC + '\n;globalThis.__t={normNav,normHome,wonShort,flEnds,svKind,sgrpOf,NAV_DEF,NAV_NAME,HW_DEF,SGRP};', ctx);
  // 다른 realm의 배열·객체를 이 realm 값으로 바꿔 비교
  const t = ctx.__t, J = (f) => (...a) => JSON.parse(JSON.stringify(f(...a)) ?? 'null');
  return { __t: { normNav: J(t.normNav), normHome: J(t.normHome), flEnds: J(t.flEnds), wonShort: t.wonShort, svKind: t.svKind, sgrpOf: t.sgrpOf, NAV_DEF: JSON.parse(JSON.stringify(t.NAV_DEF)), NAV_NAME: JSON.parse(JSON.stringify(t.NAV_NAME)), HW_DEF: JSON.parse(JSON.stringify(t.HW_DEF)), SGRP: JSON.parse(JSON.stringify(t.SGRP)) } };
}

test('메뉴 기본 순서·이름 11개', () => {
  const { __t } = load();
  assert.deepEqual(__t.NAV_DEF, ['home', 'income', 'expense', 'savings', 'assets', 'flow', 'welfare', 'cards', 'assistant', 'guide', 'setup']);
  assert.deepEqual(__t.NAV_DEF.map((k) => __t.NAV_NAME[k]), ['홈', '수입', '지출', '저축', '내자산', '흐름요약', '복지', '카드혜택', '금융비서', '사용법', '설정']);
  const n = __t.normNav(null);
  assert.deepEqual(n.order, __t.NAV_DEF);
  assert.deepEqual(n.hidden, []);
  assert.deepEqual(n.bar, ['home', 'expense', 'flow', 'assistant']);
});

test('메뉴 설정 정규화: 모르는 탭 제거 · 빠진 탭 보충 · 설정은 숨길 수 없음 · 하단 바 최대 5개', () => {
  const { __t } = load();
  const n = __t.normNav({ order: ['setup', 'flow', 'oops', 'home'], names: { flow: ' Flow ', welfare: '회사복지', home: '' }, hidden: ['setup', 'guide', 'welfare', 'nope'], bar: ['guide', 'home', 'flow', 'expense', 'cards', 'income', 'savings'] });
  assert.equal(n.order.length, 11);
  assert.deepEqual(n.order.filter((k) => ['setup', 'flow', 'home'].includes(k)), ['setup', 'flow', 'home']);
  assert.equal(n.order[0], 'setup');
  assert.ok(!n.order.includes('oops'));
  assert.deepEqual(n.names, { flow: 'Flow', welfare: '회사복지' });
  assert.deepEqual(n.hidden, ['guide', 'welfare']);
  assert.deepEqual(n.bar, ['home', 'flow', 'expense', 'cards', 'income']);
});

test('직접 바꾼 순서로 저장된 메뉴에도 새 탭(흐름요약)이 내자산 다음에 끼워짐', () => {
  const { __t } = load();
  const n = __t.normNav({ order: ['home', 'income', 'expense', 'savings', 'welfare', 'cards', 'assistant', 'assets', 'guide', 'setup'] });
  assert.equal(n.order.indexOf('flow'), n.order.indexOf('assets') + 1);
  assert.equal(n.order.length, 11);
});

test('홈 위젯 정규화: 순서 유지 · 꺼짐 유지 · 빠진 블록 보충 · 모르는 블록 제거', () => {
  const { __t } = load();
  const h = __t.normHome([{ id: 'ai', on: false }, { id: 'week' }, { id: 'zzz' }, { id: 'ai' }]);
  assert.deepEqual(h.slice(0, 2), [{ id: 'ai', on: false }, { id: 'week', on: true }]);
  assert.equal(h.length, __t.HW_DEF.length);
  assert.ok(h.every((x) => x.id !== 'zzz'));
});

test('요약 금액 축약 표기', () => {
  const { __t } = load();
  assert.equal(__t.wonShort(1250000), '125만 원');
  assert.equal(__t.wonShort(12345678), '1,235만 원');
  assert.equal(__t.wonShort(9800), '9,800원');
  assert.equal(__t.wonShort(-35000), '−3.5만 원');
  assert.equal(__t.wonShort(230000000), '2.3억 원');
});

test('흐름요약: 출금처 → 입금처·사용처', () => {
  const S = { pays: [{ id: 'b1', name: '생활비 통장', kind: 'bank' }, { id: 'k1', name: '신한카드', kind: 'card' }], cats: { sav: [{ id: 's1', name: '적금' }], var: [], fix: [], in: [] } };
  const { __t } = load(S);
  assert.deepEqual(__t.flEnds({ type: 'in', cat: 'c1', pay: 'b1', place: '' }), ['월급', '생활비 통장']);
  assert.deepEqual(__t.flEnds({ type: 'var', cat: 'v1', pay: 'k1', place: '편의점' }), ['신한카드', '편의점']);
  assert.deepEqual(__t.flEnds({ type: 'sav', cat: 's1', pay: 'b1' }), ['생활비 통장', '적금']);
  assert.deepEqual(__t.flEnds({ type: 'xfer', pay: 'b1', to: 'b2' }), ['생활비 통장', '비상금 통장']);
});

test('저축 구분: 인출 · 이자 · 계좌 이체 저축 · 정기 납입 · 자유 저축', () => {
  const { __t } = load({ cats: { sav: [{ id: 's1', kind: 'installment', cycle: 'fixed' }, { id: 's2', kind: 'irregular', cycle: 'irregular' }], var: [], fix: [], in: [] } });
  assert.equal(__t.svKind({ amount: -1000, cat: 's1' }), '인출');
  assert.equal(__t.svKind({ amount: 1200, cat: 's1', place: '12월 이자' }), '이자');
  assert.equal(__t.svKind({ amount: 5000, cat: 's2', acct: 'b1' }), '계좌 이체 저축');
  assert.equal(__t.svKind({ amount: 5000, cat: 's1' }), '정기 납입');
  assert.equal(__t.svKind({ amount: 5000, cat: 's2' }), '자유 저축');
});

test('설정 5개 소분류에 14개 카드 + 새 탭 편집 카드가 모두 한 번씩', () => {
  const { __t } = load();
  assert.deepEqual(__t.SGRP.map((g) => g[1]), ['화면 · 메뉴', '예산 · 카테고리', '계좌 · 수단 · 저축', '마감 · 복지 · AI', '데이터 · 계정']);
  const all = __t.SGRP.flatMap((g) => g[2]);
  assert.equal(new Set(all).size, all.length);
  assert.equal(all.length, 16);
  assert.equal(__t.sgrpOf('pw'), 'data');
  assert.equal(__t.sgrpOf('ai'), 'due');
  assert.equal(__t.sgrpOf('tabs'), 'view');
});
