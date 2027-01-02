// 매일 포트 연습: 새 포트 몇 개를 카드로 외우고, 복습할 때가 된 것과 섞어 10문제를 푼다.
import { PORTS, CONFUSE, byPort } from './ports.js';
import * as acc from './account.js';
import { h } from './dom.js';
const GOAL = 10, NEW = 5;
const shuffle = a => { a = [...a]; for (let i = a.length; i--;) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const level = p => { const e = acc.record(p.port); return !e ? 0 : e[0] >= 4 ? 3 : e[0] >= 2 ? 2 : 1; };
const LEVEL = ['아직', '외우는 중', '익숙해요', '외웠어요'];

function plan(only) {
  if (only) return { fresh: [], qs: shuffle(only).slice(0, GOAL).map(p => ({ p, kind: Math.random() < .5 ? 'name' : 'port' })) };
  const doneToday = PORTS.filter(p => acc.record(p.port)?.[3] === acc.today());
  const dues = shuffle(PORTS.filter(p => acc.due(p.port))).sort((a, b) => level(a) - level(b)).slice(0, GOAL);
  const fresh = PORTS.filter(p => !acc.record(p.port)).slice(0, doneToday.length ? 0 : Math.min(NEW, GOAL - Math.min(dues.length, GOAL - 2)));
  const base = [...dues, ...fresh].slice(0, GOAL), qs = base.map(p => ({ p, kind: 'name' }));
  // 모자라면 같은 포트를 반대 방향으로 한 번 더, 그래도 모자라면 약한 것부터
  const weak = PORTS.filter(p => acc.record(p.port) && !base.includes(p)).sort((a, b) => level(a) - level(b) || acc.record(b.port)[2] - acc.record(a.port)[2]);
  for (const p of [...base, ...weak]) if (qs.length < GOAL) qs.push({ p, kind: 'port' });
  return { fresh, qs: shuffle(qs) };
}
function choices(p) {
  const near = shuffle(CONFUSE.filter(g => g.includes(p.port)).flat().filter(n => n !== p.port && byPort[n]).map(n => byPort[n]));
  return shuffle([p, ...new Set([...near, ...shuffle(PORTS.filter(x => x !== p))])].slice(0, 4));
}
const card = p => [h('p', { class: 'pnum' }, String(p.port)), h('h3', {}, p.name), h('p', {}, p.what), h('p', { class: 'muted' }, `${p.full} · ${p.proto}`), h('p', { class: 'tip' }, p.tip)];

export function quizView() {
  const root = h('section', { class: 'quiz' });
  let onKey = null;
  const key = e => { if (root.isConnected) onKey?.(e); else removeEventListener('keydown', key); };
  addEventListener('keydown', key);
  const show = (...kids) => { root.replaceChildren(...kids.flat().filter(Boolean)); root.querySelector('[data-focus]')?.focus({ preventScroll: true }); };

  function home() {
    onKey = null;
    const s = acc.summary(), u = acc.user(), total = s.right + s.wrong;
    const count = PORTS.reduce((a, p) => (a[level(p)]++, a), [0, 0, 0, 0]);
    const missed = PORTS.filter(p => acc.record(p.port)?.[2]).sort((a, b) => acc.record(b.port)[2] - acc.record(a.port)[2]).slice(0, 10);
    const week = Array.from({ length: 7 }, (_, i) => acc.today() - 6 + i);
    show(
      h('h1', {}, '포트 외우기'),
      h('div', { class: 'card' },
        h('p', { class: 'big' }, total >= GOAL ? `오늘 연습 끝! ${total}문제 중 ${s.right}개 맞혔어요` : total ? `오늘 ${total}문제 풀었어요` : '오늘은 아직 안 풀었어요'),
        h('p', { class: 'muted' }, `전체 ${PORTS.length}개 중 외운 포트 ${count[3]}개` + (s.streak ? ` · ${s.streak}일째 연속` : '')),
        h('div', { class: 'row' },
          h('button', { class: 'go', type: 'button', onclick: () => start() }, total ? '더 풀기' : `오늘의 ${GOAL}문제 시작`),
          missed.length ? h('button', { class: 'soft', type: 'button', onclick: () => start(missed) }, '자주 틀린 것만') : null)),
      h('div', { class: 'card' }, h('h2', {}, '최근 7일'),
        h('ul', { class: 'week' }, week.map(d => {
          const [r, w] = s.days[d] || [0, 0], dt = new Date(d * 864e5);
          return h('li', { class: r + w ? 'on' : '' }, h('span', {}, '일월화수목금토'[dt.getUTCDay()]), h('b', {}, r + w ? `${r}/${r + w}` : '-'));
        })), h('p', { class: 'muted' }, '맞힌 수 / 푼 수')),
      u ? null : h('p', { class: 'hint' }, '지금은 이 기기에만 기록돼요. ', h('a', { href: '#/login' }, '로그인하면'), ' 다른 기기에서도 이어서 할 수 있어요.'),
      h('div', { class: 'card' }, h('h2', {}, '포트 표'), h('p', { class: 'muted' }, '누르면 외우는 방법이 나와요.'),
        h('div', { class: 'ptable' }, PORTS.map(p => {
          const e = acc.record(p.port);
          return h('details', {}, h('summary', {}, h('b', {}, String(p.port)), h('span', {}, p.name), h('i', { class: 'lv lv' + level(p) }, LEVEL[level(p)])),
            h('div', {}, h('p', {}, p.what), h('p', { class: 'tip' }, p.tip), h('p', { class: 'muted' }, e ? `맞힘 ${e[1]}번, 틀림 ${e[2]}번` : '아직 안 풀어 봤어요')));
        }))));
    scrollTo(0, 0);
  }

  function start(only) {
    const { fresh, qs } = plan(only), retry = [];
    let right = 0;
    const quit = () => h('button', { class: 'plain', type: 'button', onclick: home }, '그만하기');
    const learn = i => {
      if (i >= fresh.length) return ask(0, qs, false);
      const next = () => learn(i + 1);
      onKey = null;
      show(h('div', { class: 'bar' }, h('span', {}, `새 포트 외우기 ${i + 1}/${fresh.length}`), quit()),
        h('div', { class: 'card learn' }, card(fresh[i])),
        h('button', { class: 'go wide', type: 'button', 'data-focus': true, onclick: next }, i + 1 < fresh.length ? '외웠어요, 다음' : '문제 풀기'));
    };
    const ask = (i, list, again) => {
      if (i >= list.length) return !again && retry.length ? ask(0, retry.splice(0), true) : done();
      const { p, kind } = list[i], opts = choices(p);
      const label = x => kind === 'name' ? x.name : String(x.port);
      const out = h('div', { role: 'status' });
      const pick = x => {
        if (!onKey) return;
        onKey = null;
        const ok = x === p;
        if (!again) { acc.answer(p.port, ok); if (ok) right++; else retry.push(list[i]); }
        btns.forEach((b, k) => { b.disabled = true; if (opts[k] === p) b.classList.add('ok'); else if (opts[k] === x) b.classList.add('no'); });
        out.replaceChildren(h('div', { class: 'card answer' }, h('p', { class: 'big' }, ok ? '맞았어요' : `아쉬워요. 답은 ${p.port}번 ${p.name}`), h('p', {}, p.what), h('p', { class: 'tip' }, p.tip)),
          h('button', { class: 'go wide', type: 'button', onclick: () => ask(i + 1, list, again) }, '다음'));
        out.lastChild.focus({ preventScroll: true }); out.lastChild.scrollIntoView({ block: 'nearest' });
      };
      const btns = opts.map((x, k) => h('button', { class: 'opt', type: 'button', onclick: () => pick(x) }, h('small', {}, String(k + 1)), label(x)));
      onKey = e => { const x = opts[Number(e.key) - 1]; if (x && !e.metaKey && !e.ctrlKey && !e.altKey) pick(x); };
      show(h('div', { class: 'bar' }, h('span', {}, `${again ? '틀린 문제 다시' : '문제'} ${i + 1}/${list.length}`), quit()),
        h('div', { class: 'ask' }, kind === 'name'
          ? [h('p', { class: 'pnum' }, String(p.port)), h('h2', {}, '이 포트를 쓰는 서비스는?')]
          : [h('p', { class: 'pname' }, p.name), h('p', { class: 'muted' }, p.what), h('h2', {}, '몇 번 포트일까요?')]),
        h('div', { class: 'opts' }, btns), out);
      scrollTo(0, 0);
    };
    const done = () => {
      onKey = null;
      acc.flush();
      show(h('div', { class: 'card center' }, h('p', { class: 'pnum' }, `${right}/${qs.length}`),
        h('p', { class: 'big' }, right === qs.length ? '전부 맞혔어요!' : '틀린 문제는 내일 다시 나와요'),
        h('div', { class: 'row' }, h('button', { class: 'go', type: 'button', 'data-focus': true, onclick: home }, '기록 보기'), h('a', { class: 'soft', href: '#/' }, '오늘 이슈 읽기'))));
      scrollTo(0, 0);
    };
    learn(0);
  }
  home();
  return root;
}

export function loginView(message) {
  const u = acc.user(), msg = h('p', { class: 'msg', role: 'alert' }, message || '');
  if (u) {
    const s = acc.summary();
    return h('section', { class: 'quiz' }, h('h1', {}, `${u.name}님, 안녕하세요`),
      h('div', { class: 'card' }, h('p', {}, u.email || ''), h('p', { class: 'muted' }, `오늘 ${s.right}개 맞히고 ${s.wrong}개 틀렸어요. 기록은 이 계정에 저장돼요.`),
        h('div', { class: 'row' }, h('a', { class: 'go', href: '#/quiz' }, '포트 퀴즈로'),
          h('button', { class: 'soft', type: 'button', async onclick() { await acc.signOut(); dispatchEvent(new Event('hashchange')); } }, '로그아웃')),
        h('p', { class: 'muted' }, '킹받쥬 게임 사이트와 같은 계정이라 로그아웃도 함께 돼요.')));
  }
  let joining = false;
  const email = h('input', { type: 'email', name: 'email', autocomplete: 'email', required: true }), pw = h('input', { type: 'password', name: 'password', autocomplete: 'current-password', minlength: 6, required: true });
  const submit = h('button', { class: 'go wide', type: 'submit' }, '로그인');
  const swap = h('button', { class: 'plain', type: 'button', onclick() { joining = !joining; submit.textContent = joining ? '가입하기' : '로그인'; swap.textContent = joining ? '이미 계정이 있어요' : '처음이라면 가입하기'; pw.autocomplete = joining ? 'new-password' : 'current-password'; } }, '처음이라면 가입하기');
  return h('section', { class: 'quiz' }, h('h1', {}, '로그인'),
    h('div', { class: 'card' }, h('p', {}, '킹받쥬 게임 사이트에서 쓰던 계정을 그대로 쓸 수 있어요. 로그인하면 퀴즈 기록이 저장돼요.'),
      h('button', { class: 'soft wide', type: 'button', onclick: acc.signInWithGoogle }, '구글로 계속하기'),
      h('form', { async onsubmit(e) {
        e.preventDefault(); submit.disabled = true; msg.textContent = '';
        try {
          const ready = joining ? await acc.signUp(email.value, pw.value) : await acc.signIn(email.value, pw.value);
          if (ready) location.hash = '#/quiz';
          else msg.textContent = '확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.';
        } catch (err) { msg.textContent = err.message; }
        submit.disabled = false;
      } }, h('label', {}, '이메일', email), h('label', {}, '비밀번호', pw), msg, submit), swap));
}
