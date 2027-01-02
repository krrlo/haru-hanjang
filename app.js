import { h } from './dom.js';
import { quizView, loginView } from './quiz.js';
import * as acc from './account.js';
const app = document.getElementById('app');
const WK = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const cache = {};
// 하루 한 번 바뀌는 파일이라 매번 새 버전이 있는지 확인한다
const get = p => cache[p] ||= fetch('data/' + p, { cache: 'no-cache' })
  .then(r => { if (!r.ok) throw Error(p + ' ' + r.status); return r.json(); })
  .catch(e => { delete cache[p]; throw e; });
const parts = d => d.split('-').map(Number);
const weekday = d => new Date(d + 'T00:00:00Z').getUTCDay();
const md = d => { const [, m, n] = parts(d); return `${m}월 ${n}일`; };
const ink = d => ({ 0: 'sun', 6: 'sat' })[weekday(d)] || '';

// 본문에서 용어가 처음 나온 자리에 밑줄을 긋고, 누르면 바로 아래에 뜻을 펼친다
function paragraph(text, terms, used) {
  const p = h('p');
  let rest = text;
  while (rest) {
    let hit = null;
    for (const t of terms) {
      const i = used.has(t.name) ? -1 : rest.indexOf(t.name);
      if (i >= 0 && (!hit || i < hit.i || (i === hit.i && t.name.length > hit.t.name.length))) hit = { i, t };
    }
    if (!hit) { p.append(rest); break; }
    const { i, t } = hit;
    used.add(t.name);
    const def = h('span', { class: 'def', role: 'note', hidden: true }, t.desc);
    def.style.display = 'none';
    const btn = h('button', { class: 'term', type: 'button', 'aria-expanded': 'false', onclick() {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', open);
      def.hidden = !open; def.style.display = open ? '' : 'none';
    } }, t.name);
    p.append(rest.slice(0, i), btn);
    (p.defs ||= []).push(def);
    rest = rest.slice(i + t.name.length);
  }
  return [p, ...(p.defs || [])];
}

const sources = list => h('div', { class: 'src' }, '출처', h('ul', {}, list.map(s =>
        h('li', {}, h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, `${s.name}: ${s.title}`), ` (${md(s.date)})`))));

function issueView(it, open) {
  const used = new Set();
  const sec = (title, list) => [h('h3', {}, title), ...list.flatMap(x => paragraph(x, it.terms, used))];
  return h('details', { class: 'issue', id: it.id, 'data-cat': it.category, open },
    h('summary', {}, h('h2', {}, it.title), h('p', { class: 'sum' }, it.tag ? h('b', {}, it.tag) : null, it.summary)),
    h('div', { class: 'body' },
      sec('무슨 일이에요?', it.what), sec('왜 중요해요?', it.why),
      it.bank ? h('div', { class: 'bank' }, h('h3', {}, '은행 전산에서는'), paragraph(it.bank, it.terms, used)) : null,
      it.watch ? sec('다음에 볼 것', [it.watch]) : null,
      sources(it.sources)));
}

function monthView(date, days) {
  const [y, m] = parts(date), have = new Set(days), pre = date.slice(0, 8);
  const cells = ['일', '월', '화', '수', '목', '금', '토'].map(x => h('span', {}, x));
  for (let i = weekday(pre + '01'); i--;) cells.push(h('span'));
  for (let n = 1, last = new Date(Date.UTC(y, m, 0)).getUTCDate(); n <= last; n++) {
    const d = pre + String(n).padStart(2, '0');
    cells.push(have.has(d) ? h('a', { href: '#/' + d, class: ink(d), 'aria-label': md(d), 'aria-current': d === date && 'date' }, String(n)) : h('span', {}, String(n)));
  }
  return h('details', { class: 'month', open: matchMedia('(min-width:56rem)').matches }, h('summary', {}, `${m}월 달력에서 고르기`), h('div', { class: 'grid' }, cells));
}

const TABS = { all: '한눈에', it: 'IT', eco: '경제·주식', news: '꼭 알 뉴스' };
const CAT = { it: 'IT', eco: '경제', news: '뉴스' };
const block = (title, note, ...kids) => h('div', { class: 'block' }, h('h3', { class: 'bt' }, title, note ? h('small', {}, note) : null), kids);

function lessonView(l) {
  const used = new Set();
  return h('details', { class: 'issue' }, h('summary', {}, h('h2', {}, l.title), h('p', { class: 'sum' }, l.summary)),
    h('div', { class: 'body' }, l.body.flatMap(x => paragraph(x, l.terms, used)),
      l.sources?.length ? sources(l.sources) : null));
}
const videoView = v => {
  const id = new URL(v.url).searchParams.get('v');
  return h('li', {}, h('a', { href: v.url, target: '_blank', rel: 'noopener noreferrer' },
    h('img', { src: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, alt: '', width: 320, height: 180, loading: 'lazy' }),
    h('span', {}, h('b', {}, v.title), h('small', {}, [v.channel, v.views].filter(Boolean).join(' · ')), h('small', {}, v.why))));
};
const repoView = r => h('li', {}, h('a', { href: 'https://github.com/' + r.name, target: '_blank', rel: 'noopener noreferrer' },
  h('span', {}, h('b', {}, r.name), h('em', {}, `★ ${r.stars.toLocaleString('ko-KR')}`)), h('small', {}, r.desc)));

async function dayView(date, seg) {
  const days = (await get('index.json')).days;            // 최신 날짜가 앞
  date ||= days[0];
  const at = days.indexOf(date);
  if (at < 0) return h('p', { class: 'note' }, '이 날짜에는 발행된 이슈가 없어요. ', h('a', { href: '#/' }, '최신 이슈 보기'));
  const data = await get(date + '.json');
  const tab = TABS[seg] ? seg : 'all', issueId = TABS[seg] ? null : seg;
  const [y, m, n] = parts(date), prev = days[at + 1], next = days[at - 1];
  const to = d => `#/${d}` + (tab === 'all' ? '' : '/' + tab);
  const move = f => ({ '▲': 'up', '▼': 'down' })[f.change[0]];
  const pick = f => data.issues.filter(f).map(it => issueView(it, it.id === issueId));
  const section = (key, ...kids) => tab === 'all' || tab === key ? h('section', { class: 'sec' }, h('h2', { class: 'st' }, TABS[key]), kids) : null;
  const q = acc.summary(), solved = q.right + q.wrong;
  document.title = `${md(date)} IT·경제 이슈 · 하루 한 장`;
  const security = pick(i => i.category === 'IT' && i.tag === '보안');
  return h('div', { class: 'day ' + ink(date) },
    h('section', { class: 'leaf', 'aria-label': '날짜와 시세' },
      h('h1', {}, h('span', {}, `${y}년`, h('br'), `${m}월`), h('span', { class: 'num' }, String(n)), h('span', { class: 'wk' }, WK[weekday(date)])),
      data.figures?.length ? [h('ul', { class: 'figs' }, data.figures.map(f => h('li', {}, h('span', {}, f.name), h('b', {}, f.value), h('i', { class: move(f) }, f.change)))),
        data.figuresNote ? h('p', { class: 'muted' }, data.figuresNote) : null] : null,
      h('div', { class: 'turn' },
        prev ? h('a', { href: to(prev) }, `← ${md(prev)}`) : h('span', {}, '여기가 첫 장이에요'),
        next ? h('a', { href: to(next) }, `${md(next)} →`) : null),
      monthView(date, days)),
    h('div', {},
      h('nav', { class: 'tabs', 'aria-label': '분야' }, Object.entries(TABS).map(([k, name]) => h('a', { href: `#/${date}` + (k === 'all' ? '' : '/' + k), 'data-keep': true, 'aria-current': k === tab && 'page' }, name))),
      tab === 'all' && data.brief ? h('div', { class: 'brief' }, h('h2', {}, '오늘 이것만은'), h('ol', {}, data.brief.map(x => h('li', {}, x)))) : null,
      tab === 'all' || tab === 'it' ? h('a', { class: 'daily', href: '#/quiz' }, h('b', {}, '오늘의 포트 퀴즈'), h('span', {}, solved ? `${q.right}개 맞힘, ${q.wrong}개 틀림` : '10문제, 아직 안 풀었어요')) : null,
      section('it', pick(i => i.category === 'IT' && i.tag !== '보안'),
        security.length ? block('보안 뉴스', null, security) : null,
        data.lesson ? block('은행 전산 지식 하나', null, lessonView(data.lesson)) : null,
        data.videos ? block('인기 IT 유튜브', null, h('ul', { class: 'videos' }, data.videos.map(videoView))) : null,
        data.repos ? block('깃허브에서 뜨는 프로젝트', data.reposNote, h('ul', { class: 'repos' }, data.repos.map(repoView))) : null),
      section('eco', pick(i => i.category === '경제')),
      data.issues.some(i => i.category === '뉴스') || tab === 'news' ? section('news', pick(i => i.category === '뉴스').concat(data.issues.some(i => i.category === '뉴스') ? [] : h('p', { class: 'note' }, '이날은 이 분야 소식이 없어요.'))) : null));
}

async function termsView() {
  const all = await get('terms.json');
  const dl = h('dl'), none = h('p', { class: 'note' }, '찾는 용어가 아직 없어요.');
  const draw = q => {
    const hit = all.filter(t => (t.name + t.desc).toLowerCase().includes(q));
    dl.replaceChildren(...hit.map(t => h('div', {}, h('dt', {}, t.name), h('dd', {}, t.desc), h('dd', {}, h('a', { href: `#/${t.date}/${t.issue}` }, `${md(t.date)} 이슈에서 보기`)))));
    dl.hidden = !hit.length; none.hidden = !!hit.length;
  };
  draw('');
  document.title = '용어장 · 하루 한 장';
  return h('section', { class: 'terms' }, h('h1', {}, `지금까지 나온 용어 ${all.length}개`),
    h('input', { type: 'search', placeholder: '용어 찾기', 'aria-label': '용어 찾기', oninput: e => draw(e.target.value.trim().toLowerCase()) }), dl, none);
}

let turn = 0, loginNote = '';
async function route(e) {
  const me = ++turn, y = scrollY;
  const [a, b] = location.hash.replace(/^#\/?/, '').split('/');
  const page = ['terms', 'quiz', 'login'].includes(a) ? a : 'day';
  document.querySelectorAll('[data-nav]').forEach(x => x.dataset.nav === page ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
  document.querySelector('[data-nav=login]').textContent = acc.user()?.name || '로그인';
  let view;
  try {
    view = page === 'quiz' ? quizView() : page === 'login' ? loginView(loginNote) : page === 'terms' ? await termsView() : await dayView(a, b);
    if (page === 'quiz' || page === 'login') document.title = (page === 'quiz' ? '포트 외우기' : '로그인') + ' · 하루 한 장';
    loginNote = '';
  } catch (err) { console.error(err); view = h('p', { class: 'note' }, '이슈를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.'); }
  if (me !== turn) return;                                // 그사이 다른 화면으로 넘어갔으면 버린다
  app.replaceChildren(view);
  const target = b && document.getElementById(b), tabs = TABS[b] || keepTab ? app.querySelector('.tabs') : null;
  keepTab = false;
  if (target) target.scrollIntoView();
  else if (tabs && e) scrollTo(0, Math.min(y, tabs.getBoundingClientRect().top + scrollY));   // 탭만 바꿨을 때는 달력까지 되돌아가지 않는다
  else scrollTo(0, 0);
}
let keepTab = false;
addEventListener('click', e => { if (e.target.closest?.('[data-keep]')) keepTab = true; });
addEventListener('hashchange', route);

const failed = await acc.consumeRedirect();
if (failed) { loginNote = failed; history.replaceState(null, '', '#/login'); }
await route();
// 다른 기기의 기록을 받아 오면 숫자가 바뀌므로, 문제를 푸는 중이 아닐 때만 다시 그린다
if (acc.user()) acc.sync().then(() => { if (!document.querySelector('.opts, .learn, .issue[open]')) route(true); }).catch(err => console.warn(err.message));
