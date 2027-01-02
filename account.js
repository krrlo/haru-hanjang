// 로그인과 기록 저장. 킹받쥬 허브와 같은 Supabase 계정을 쓴다.
// 기록은 계정의 user_metadata.haru 한 칸에만 저장하므로 따로 DB 표를 만들 필요가 없고, 게임 데이터는 건드리지 않는다.
const URL_BASE = 'https://shitinknriytxdbmhyny.supabase.co';
const API_KEY = 'sb_publishable_MmM3NBM9bnItmWGvNJ1Q1g_V1NVxzT4';   // 공개돼도 되는 키. secret 키는 절대 넣지 말 것
const SESSION = 'gp-session-v1';                                    // 허브와 같은 이름이라 한쪽에서 로그인하면 여기도 로그인된다
const MESSAGES = [
  [/invalid login credentials/i, '이메일 또는 비밀번호가 맞지 않아요.'],
  [/already (been )?registered/i, '이미 가입된 이메일이에요. 로그인해 주세요.'],
  [/at least 6 characters|password should be/i, '비밀번호는 6자 이상이어야 해요.'],
  [/email not confirmed/i, '받은 편지함의 확인 메일을 먼저 눌러 주세요.'],
  [/valid email|invalid format|email address .* is invalid/i, '이메일 형식을 확인해 주세요.'],
  [/rate limit|too many/i, '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.'],
];
const friendly = d => {
  const raw = d?.error_description || d?.msg || d?.message || d?.error || '';
  return MESSAGES.find(([re]) => re.test(raw))?.[1] || (raw ? `오류: ${raw}` : '알 수 없는 오류가 났어요.');
};
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch {} };

async function call(path, { method = 'GET', body, token, keepalive } = {}) {
  let res;
  try {
    res = await fetch(URL_BASE + path, { method, keepalive, body: body && JSON.stringify(body),
      headers: { apikey: API_KEY, ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }) } });
  } catch { throw new Error('서버에 연결하지 못했어요. 인터넷을 확인해 주세요.'); }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(friendly(data)), { status: res.status });
  return data;
}
const keep = d => write(SESSION, { access_token: d.access_token, refresh_token: d.refresh_token,
  expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600), user: d.user });

export function user() {
  const u = read(SESSION)?.user;
  if (!u) return null;
  const m = u.user_metadata || {};
  return { id: u.id, email: u.email, name: String(m.nickname || m.name || m.full_name || (u.email || '').split('@')[0] || '나').slice(0, 12) };
}
async function token() {
  const s = read(SESSION);
  if (!s) return null;
  if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
  try { const d = await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } }); keep(d); return d.access_token; }
  catch (e) {
    if (e.status >= 400 && e.status < 500) write(SESSION, null);   // 로그인이 정말 끝났을 때만. 인터넷이 끊긴 것뿐이면 그대로 둔다
    return null;
  }
}
export async function signIn(email, password) { keep(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } })); await syncQuietly(); return true; }
const syncQuietly = () => sync().catch(e => console.warn(e.message));   // 로그인은 됐으니 기록은 다음에 다시 맞춘다
export async function signUp(email, password) {
  const d = await call('/auth/v1/signup', { method: 'POST', body: { email, password } });
  if (!d?.access_token) return false;                     // 메일 확인이 필요한 설정
  keep(d); await syncQuietly(); return true;
}
export function signInWithGoogle() {
  location.href = `${URL_BASE}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(location.origin + location.pathname)}`;
}
export async function signOut() {
  await flush();
  const t = read(SESSION)?.access_token;
  write(SESSION, null); state = load();
  if (t) call('/auth/v1/logout', { method: 'POST', token: t }).catch(() => {});
}
// 구글에서 돌아오면 주소 뒤에 토큰이 붙어 온다. 읽은 뒤 주소창에서 바로 지운다.
export async function consumeRedirect() {
  const q = new URLSearchParams(location.hash.slice(1));
  if (!q.get('access_token') && !q.get('error')) return null;
  history.replaceState(null, '', location.pathname + '#/quiz');
  if (q.get('error')) return friendly({ error: q.get('error_description') || q.get('error') });
  try {
    const t = q.get('access_token');
    keep({ access_token: t, refresh_token: q.get('refresh_token'), expires_at: Number(q.get('expires_at')) || 0, expires_in: Number(q.get('expires_in')), user: await call('/auth/v1/user', { token: t }) });
    return null;
  } catch (e) { return e.message; }
}

/* ---------- 포트 퀴즈 기록 ----------
   p: { 포트: [단계, 맞힘, 틀림, 마지막 날, 마지막 시각(분)] },  d: { 날짜번호: [맞힘, 틀림] } */
export const today = () => Math.floor((Date.now() + 9 * 3600e3) / 864e5);    // 한국 날짜를 번호로
const WAIT = [1, 1, 2, 4, 8, 16, 30];                                        // 단계별로 며칠 뒤에 다시 물을지
const KEEP_DAYS = 45;                                                        // 계정에 싣는 양이 커지지 않게 최근 것만
const slot = () => 'haru-v1:' + (user()?.id || 'guest');
const clean = s => ({ p: s?.p || {}, d: s?.d || {} });
const load = () => clean(read(slot()));
let state = load(), timer = 0, dirty = false;

function merge(a, b) {
  const p = { ...a.p }, d = { ...a.d };
  for (const k in b.p) if (!p[k] || b.p[k][4] > p[k][4]) p[k] = b.p[k];
  for (const k in b.d) if (!d[k] || b.d[k][0] + b.d[k][1] > d[k][0] + d[k][1]) d[k] = b.d[k];
  for (const k in d) if (k < today() - KEEP_DAYS) delete d[k];
  return { p, d };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export async function sync() {
  const u = user();
  if (!u) { state = load(); return; }
  state = merge(load(), clean(read('haru-v1:guest')));                       // 로그인 전에 푼 기록도 계정으로 옮긴다
  write(slot(), state);
  const t = await token();
  if (!t) return;
  const fresh = await call('/auth/v1/user', { token: t });
  const server = clean(fresh.user_metadata?.haru), merged = merge(server, state);
  state = merged; write(slot(), state);
  if (!same(server, merged)) await push(); else write('haru-v1:guest', null);
}
async function push(keepalive) {
  const t = await token();
  if (!t) throw new Error('로그인이 만료됐어요. 다시 로그인해 주세요.');
  dirty = false;
  try {
    const d = await call('/auth/v1/user', { method: 'PUT', token: t, body: { data: { haru: state } }, keepalive });
    const s = read(SESSION); if (s && d?.id) write(SESSION, { ...s, user: d });
    write('haru-v1:guest', null);
  } catch (e) { dirty = true; throw e; }
}
export async function flush(keepalive) { clearTimeout(timer); if (dirty && user()) await push(keepalive).catch(() => {}); }
addEventListener('visibilitychange', () => { if (document.hidden) flush(true); });

export function answer(port, ok) {
  const day = today(), e = state.p[port] ||= [0, 0, 0, 0, 0], t = state.d[day] ||= [0, 0];
  if (!ok) e[0] = 0;
  else if (e[3] !== day) e[0] = Math.min(e[0] + 1, WAIT.length - 1);          // 하루에 한 단계만 오른다
  e[ok ? 1 : 2]++; t[ok ? 0 : 1]++;
  e[3] = day; e[4] = Math.floor(Date.now() / 6e4);
  write(slot(), state);
  dirty = true; clearTimeout(timer); timer = setTimeout(flush, 1500);
}
export const record = port => state.p[port];
export const due = port => { const e = state.p[port]; return !!e && e[3] + WAIT[e[0]] <= today(); };
export function summary() {
  const [right, wrong] = state.d[today()] || [0, 0];
  let streak = 0;
  for (let d = today() - (state.d[today()] ? 0 : 1); state.d[d]; d--) streak++;
  return { right, wrong, streak, days: state.d };
}
