(() => {
  const STORE_KEY = 'ribbonkey_store_v1';
  const THEMES = [
    { id: 'ribbon', name: '草莓丝带', swatch: 'linear-gradient(135deg,#f8c8d8,#e68da6)', meta: '#fffdf9' },
    { id: 'lavender', name: '芋泥薰衣草', swatch: 'linear-gradient(135deg,#e2d4f7,#a68ad9)', meta: '#fdfbff' },
    { id: 'butter', name: '焦糖布丁', swatch: 'linear-gradient(135deg,#f7e0bd,#d99b52)', meta: '#fffdf7' },
    { id: 'mint', name: '薄荷奶绿', swatch: 'linear-gradient(135deg,#c9ebd9,#68b294)', meta: '#f9fefc' },
    { id: 'velvet', name: '丝绒夜语', swatch: 'linear-gradient(135deg,#3a2b38,#e691ac)', meta: '#1b161b' },
  ];
  const NO_CHECKIN_RE = /(?:^|\.)(?:openai\.com|googleapis\.com|anthropic\.com|deepseek\.com|openrouter\.ai|siliconflow\.cn|aliyuncs\.com|volces\.com|volcengine\.com|x\.ai|groq\.com|mistral\.ai|moonshot\.cn|minimaxi\.com|bigmodel\.cn|lingyiwanwu\.com|baichuan-ai\.com|nvidia\.com|together\.xyz|fireworks\.ai|perplexity\.ai|cohere\.com|huggingface\.co|azure\.com|githubcopilot\.com|google\.com)$/i;

  let store = loadStore();
  let filter = 'all', query = '', batchMode = false;
  const picked = new Set();
  let toastTimer = 0;

  function loadStore() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        return {
          theme: THEMES.some(t => t.id === raw.theme) ? raw.theme : 'ribbon',
          sites: Array.isArray(raw.sites) ? raw.sites : [],
          groups: Array.isArray(raw.groups) ? raw.groups : [],
          proxyUrl: typeof raw.proxyUrl === 'string' ? raw.proxyUrl : '',
          ratio: Number(raw.ratio) || 500000,
        };
      }
    } catch {}
    return { theme: 'ribbon', sites: [], groups: [], proxyUrl: '', ratio: 500000 };
  }
  let unsaved = false;
  function saveStore() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
      if (unsaved) { unsaved = false; toast('已恢复本地保存'); }
      return true;
    } catch {
      unsaved = true;
      toast('本地保存失败，请先导出备份再刷新');
      return false;
    }
  }
  function applyTheme(id, persist = true) {
    const t = THEMES.find(x => x.id === id) || THEMES[0];
    store.theme = t.id;
    document.documentElement.setAttribute('data-theme', t.id);
    const meta = document.getElementById('meta-theme-color');
    if (meta) meta.setAttribute('content', t.meta);
    if (persist) saveStore();
  }
  // Initial paint must not overwrite storage on a failed read.
  applyTheme(store.theme, false);

  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => 's_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  const todayKey = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const fmtTime = ts => { if (!ts) return ''; const d = new Date(ts); if (Number.isNaN(d.getTime())) return ''; return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const fmtNum = v => Number.isFinite(v) ? String(Math.round(v * 100) / 100) : '';
  const getOrigin = u => { const raw = String(u || '').trim(); if (!raw) return ''; try { return new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw).origin; } catch { return ''; } };
  const getApiBase = s => { const b = String(s?.apiBase || '').trim(); if (b) return b.replace(/\/+$/, ''); const o = getOrigin(s?.url); return o ? o + '/v1' : ''; };
  const maskKey = k => { const s = String(k || '').trim(); if (!s) return '未填写'; if (s.length <= 10) return s.slice(0, 3) + '••••' + s.slice(-2); return s.slice(0, 4) + '••••••••••' + s.slice(-4); };
  const isDoneToday = s => s?.checkinType !== 'none' && s?.lastCheckinDate === todayKey();
  const fmtBal = s => { const c = String(s?.currency || '¥'), b = String(s?.balance ?? '').trim(); return b ? c + b : c + '--'; };
  const isKnownNoCheckin = u => { const o = getOrigin(u); if (!o) return false; try { return NO_CHECKIN_RE.test(new URL(o).hostname); } catch { return false; } };

  function toast(msg, ms = 2600) {
    if (unsaved) msg = '本地保存失败，刷新会丢失更改，请立即导出备份';
    const el = $('toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); if (unsaved) return; toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }
  async function copyText(txt, label = '内容') {
    const s = String(txt || '').trim();
    if (!s) return toast(label + '为空');
    try { await navigator.clipboard.writeText(s); toast('已复制' + label); }
    catch {
      try { const ta = document.createElement('textarea'); ta.value = s; ta.style.cssText = 'position:fixed;opacity:0'; document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('已复制' + label); }
      catch { toast('复制失败，请手动复制'); }
    }
  }

  let modalOnClose = null;
  function closeModal() {
    $('mask').classList.remove('open'); $('mask').setAttribute('aria-hidden', 'true');
    if (modalOnClose) { const fn = modalOnClose; modalOnClose = null; fn(); }
  }
  $('m-close').onclick = closeModal;
  $('mask').onclick = e => { if (e.target === $('mask')) closeModal(); };
  function openModal({ title = '', bodyHTML = '', buttons = [], onClose = null }) {
    modalOnClose = onClose; $('m-title').textContent = title; $('m-body').innerHTML = bodyHTML;
    const foot = $('m-foot'); foot.innerHTML = ''; foot.style.display = buttons.length ? 'flex' : 'none';
    buttons.forEach(b => {
      const el = document.createElement('button'); el.type = 'button';
      el.className = 'mbtn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : '');
      el.textContent = b.label;
      el.onclick = async () => { if (b.onClick) { const keep = await b.onClick(); if (keep === false) return; } closeModal(); };
      foot.append(el);
    });
    $('mask').classList.add('open'); $('mask').setAttribute('aria-hidden', 'false');
    return { close: closeModal };
  }

  const SELF_PROXY_CODE = [
    "export default {",
    "  async fetch(request) {",
    "    const cors = {",
    "      'access-control-allow-origin': '*',",
    "      'access-control-allow-headers': '*',",
    "      'access-control-allow-methods': 'GET,POST,OPTIONS',",
    "    };",
    "    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });",
    "    const u = new URL(request.url).searchParams.get('u');",
    "    if (!u) return new Response('missing u', { status: 400, headers: cors });",
    "    let target; try { target = new URL(u); } catch { return new Response('bad u', { status: 400, headers: cors }); }",
    "    if (!/^https?:$/.test(target.protocol)) return new Response('protocol not allowed', { status: 400, headers: cors });",
    "    const headers = new Headers();",
    "    for (const k of ['authorization','new-api-user','rix-api-user','veloera-user','one-api-user','x-user-id','content-type','accept']) {",
    "      const v = request.headers.get(k); if (v) headers.set(k, v);",
    "    }",
    "    const init = { method: request.method, headers };",
    "    if (request.method !== 'GET' && request.method !== 'HEAD') init.body = await request.arrayBuffer();",
    "    const res = await fetch(target.toString(), init);",
    "    const out = new Headers({ 'content-type': res.headers.get('content-type') || 'application/json' });",
    "    Object.keys(cors).forEach(k => out.set(k, cors[k]));",
    "    return new Response(res.body, { status: res.status, headers: out });",
    "  }",
    "};"
  ].join("\n");

  async function proxyReq(url, method = 'GET', headers = {}, body = null, timeoutMs = 11000) {
    const cleanHeaders = {};
    Object.entries(headers || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v) !== '' && /^(?:authorization|new-api-user|rix-api-user|veloera-user|one-api-user|x-user-id|content-type|accept)$/i.test(k)) {
        cleanHeaders[k] = String(v);
      }
    });
    const m = String(method || 'GET').toUpperCase();
    const doFetch = async (reqUrl) => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const init = { method: m, headers: { ...cleanHeaders }, signal: ctrl.signal };
        if (m === 'POST' && body !== null && body !== undefined) {
          init.body = typeof body === 'string' ? body : JSON.stringify(body);
          if (!init.headers['Content-Type'] && !init.headers['content-type']) init.headers['Content-Type'] = 'application/json';
        }
        const res = await fetch(reqUrl, init);
        const txt = await res.text();
        let parsed = null; try { parsed = JSON.parse(txt); } catch {}
        return { ok: res.ok, status: res.status, contentType: res.headers.get('content-type') || '', json: parsed, text: parsed ? undefined : txt.slice(0, 6000) };
      } finally { clearTimeout(t); }
    };
    const custom = String(store.proxyUrl || '').trim().replace(/\/+$/, '');
    if (custom && /^https?:\/\//i.test(custom)) {
      try {
        const pUrl = custom + (custom.includes('?') ? '&u=' : '?u=') + encodeURIComponent(url);
        return await doFetch(pUrl);
      } catch (e) {
        return { ok: false, status: 0, error: e?.name === 'AbortError' ? 'TIMEOUT' : 'PROXY_FAILED' };
      }
    }
    try {
      return await doFetch(url);
    } catch (e) {
      return { ok: false, status: 0, corsBlocked: true, error: e?.name === 'AbortError' ? 'TIMEOUT' : 'CORS_OR_NETWORK' };
    }
  }
  function userHeaders(site, origin) {
    const h = {};
    const tok = String(site.accessToken || '').trim(), ck = String(site.cookie || '').trim(), uidVal = String(site.userId || '').trim();
    if (tok) h['Authorization'] = 'Bearer ' + tok;
    if (ck) h['Cookie'] = ck;
    if (uidVal) { h['New-Api-User'] = uidVal; h['Rix-Api-User'] = uidVal; h['Veloera-User'] = uidVal; h['One-Api-User'] = uidVal; h['X-User-Id'] = uidVal; }
    if (origin) { h['Origin'] = origin; h['Referer'] = origin + '/'; }
    return h;
  }

  async function detectCapabilities(site) {
    const origin = getOrigin(site.url || site.apiBase);
    if (!origin) return null;
    if (isKnownNoCheckin(origin)) { if (site.checkinType === 'auto' && !site.checkinUrl) site.checkinType = 'none'; site.checkinDetected = 'no'; saveStore(); return 'no'; }
    let detected = null;
    try {
      const st = await proxyReq(origin + '/api/status', 'GET', { Origin: origin, Referer: origin + '/' }, null, 7500);
      const d = st?.json?.data;
      if (st?.ok && d && typeof d === 'object') {
        if (typeof d.quota_per_unit === 'number' && d.quota_per_unit > 0 && (!site.quotaRatio || site.quotaRatio === 500000)) site.quotaRatio = d.quota_per_unit;
        if (!site.rateCustom) {
          if (d.quota_display_type === 'CUSTOM') {
            if (typeof d.custom_currency_symbol === 'string' && d.custom_currency_symbol.trim() && (!site.currency || site.currency === '¥')) site.currency = d.custom_currency_symbol.trim().slice(0, 4);
            if (typeof d.custom_currency_exchange_rate === 'number' && d.custom_currency_exchange_rate > 0) site.exchangeRate = d.custom_currency_exchange_rate;
          } else if (d.quota_display_type === 'CNY') {
            if (!site.currency || site.currency === '$') site.currency = '¥';
            if (typeof d.usd_exchange_rate === 'number' && d.usd_exchange_rate > 0) site.exchangeRate = d.usd_exchange_rate;
          } else if (d.quota_display_type === 'USD') {
            if (!site.currency || site.currency === '¥') site.currency = '$';
            site.exchangeRate = 1;
          }
        }
        const chkKeys = ['checkin_enabled', 'check_in_enabled', 'enable_checkin', 'daily_checkin_enabled', 'sign_in_enabled', 'enable_sign_in', 'allow_checkin', 'checkin'];
        let hasTrue = false, hasFalse = false;
        for (const k of chkKeys) {
          if (d[k] === true || d[k] === 1 || d[k] === 'true') hasTrue = true;
          else if (d[k] === false || d[k] === 0 || d[k] === 'false') hasFalse = true;
        }
        if (hasTrue) { detected = 'yes'; }
        else if (hasFalse) { detected = 'no'; }
        if (!detected && (d.system_name || d.version || typeof d.quota_per_unit === 'number')) {
          let allNotFound = true;
          for (const ep of ['/api/user/checkin', '/api/user/check_in']) {
            const pr = await proxyReq(origin + ep, 'GET', userHeaders(site, origin), null, 6000);
            if ([200, 400, 401, 403].includes(pr?.status)) {
              const mTxt = String(pr?.json?.message || pr?.json?.msg || '');
              if (/未开启|未启用|未开放|不支持|已关闭|disabled|not enabled/i.test(mTxt)) { detected = 'no'; allNotFound = false; break; }
              allNotFound = false; detected = 'yes'; break;
            }
            if (![404,405].includes(pr?.status)) allNotFound = false;
          }
          if (!detected && allNotFound) { detected = 'no'; }
        }
      } else if (st?.status === 404) {
        let subOrg = origin;
        let s2 = await proxyReq(subOrg + '/api/v1/settings/public', 'GET', { Origin: subOrg }, null, 6500);
        if (s2?.status === 404) {
          try {
            const u = new URL(origin), pts = u.hostname.split('.');
            if (pts.length >= 3 && /^(?:api\d*|v1|proxy|gateway|openai|cdn|llm|ai|chat)$/i.test(pts[0])) {
              const rootOrg = u.protocol + '//' + pts.slice(1).join('.');
              const s2r = await proxyReq(rootOrg + '/api/v1/settings/public', 'GET', { Origin: rootOrg }, null, 6500);
              if (s2r?.ok && s2r?.json?.data) { s2 = s2r; subOrg = rootOrg; site.url = rootOrg; }
            }
          } catch {}
        }
        if (s2?.ok && s2?.json?.data) {
          const pr2 = await proxyReq(subOrg + '/api/v1/user/checkin', 'GET', userHeaders(site, subOrg), null, 6000);
          if ([200, 400, 401, 403].includes(pr2?.status)) {
            const mTxt = String(pr2?.json?.message || pr2?.json?.msg || '');
            if (/未开启|未启用|未开放|不支持|已关闭|disabled|not enabled/i.test(mTxt)) { detected = 'no'; }
            else { detected = 'yes'; }
          } else if (pr2?.status === 404 || pr2?.status === 405) { detected = 'no'; }
        } else {
          const pr = await proxyReq(origin + '/api/user/checkin', 'GET', userHeaders(site, origin), null, 5500);
          if (pr?.status === 404 || pr?.status === 405) { detected = 'no'; }
        }
      }
    } catch {}
    if (detected) {
      if (detected === 'no' && site.checkinType === 'auto' && !site.checkinUrl) site.checkinType = 'none';
      site.checkinDetected = detected;
      saveStore();
    }
    return detected;
  }

  async function loginFetchCreds(origin, username, password) {
    if (!origin) throw Error('请先填写站点网址或 API 地址');
    const origins = [origin];
    try {
      const u = new URL(origin), pts = u.hostname.split('.');
      if (pts.length >= 3 && /^(?:api\d*|v1|proxy|gateway|openai|cdn|llm|ai|chat)$/i.test(pts[0])) origins.push(u.protocol + '//' + pts.slice(1).join('.'));
    } catch {}
    const endpoints = [
      { path: '/api/user/login', body: { username, password } },
      { path: '/api/v1/auth/login', body: { email: username, username, password } },
      { path: '/api/auth/login', body: { email: username, username, password } },
      { path: '/api/login', body: { username, email: username, password } },
    ];
    let saw404Only = true, lastErr = '';
    for (const org of origins) {
      for (const ep of endpoints) {
        let r;
        try { r = await proxyReq(org + ep.path, 'POST', { Origin: org, Referer: org + '/login', 'Content-Type': 'application/json' }, ep.body, 11000); }
        catch (e) { lastErr = e?.message || '网络请求失败'; saw404Only = false; continue; }
        if (r?.status === 404 || r?.status === 405) continue;
        saw404Only = false;
        const j = r?.json;
        if (r?.ok && j && j.success !== false && (j.code === undefined || j.code === 0 || j.code === 200 || j.success === true || j.token || j.access_token || j.data)) {
          const d = j.data && typeof j.data === 'object' ? j.data : j;
          const userObj = d.user && typeof d.user === 'object' ? d.user : d;
          const userId = userObj.id != null ? String(userObj.id) : (d.user_id != null ? String(d.user_id) : '');
          const cookie = String(r.cookie || '').trim();
          let accessToken = String(d.access_token || d.token || j.access_token || j.token || '').trim();
          const quota = typeof userObj.quota === 'number' ? userObj.quota : (typeof d.quota === 'number' ? d.quota : null);
          const directBal = typeof userObj.balance === 'number' ? userObj.balance : (typeof d.balance === 'number' ? d.balance : null);
          if (!accessToken && cookie) {
            try {
              const h = { Cookie: cookie, Origin: org, Referer: org + '/' };
              if (userId) { h['New-Api-User'] = userId; h['Rix-Api-User'] = userId; h['Veloera-User'] = userId; h['One-Api-User'] = userId; }
              const tr = await proxyReq(org + '/api/user/token', 'GET', h, null, 8500);
              if (tr?.ok && tr?.json?.success !== false && typeof tr?.json?.data === 'string' && tr.json.data.trim()) accessToken = tr.json.data.trim();
            } catch {}
          }
          return { userId, cookie, accessToken, quota, balance: directBal, panelOrigin: org };
        }
        const msg = String(j?.message || j?.msg || j?.error?.message || j?.error || '').trim();
        if (msg) lastErr = msg;
        else if (r?.status === 403) lastErr = '该站点开启了人机验证，请网页登录后粘贴 Token 或 Cookie';
        else if (r?.status === 401) lastErr = '用户名或密码错误';
        else if (r?.corsBlocked) lastErr = '该站限制跨域，请先在「设置」填入自建免费代理（点 ? 说明书查看 3 步教程）'; else if (r?.status) lastErr = '登录失败（HTTP ' + r.status + '）';
        if (ep.path === '/api/user/login' && msg) throw Error(msg);
      }
    }
    if (saw404Only) throw Error('该网址没有登录接口（404），请把「站点网址」改为平时浏览器登录的后台网址');
    throw Error(lastErr || '登录失败');
  }

  async function queryBalance(site, silent = false) {
    const origin = getOrigin(site.url || site.apiBase);
    if (!origin) { if (!silent) toast('请先填写站点网址或 API 地址'); return false; }
    if (!site.checkinDetected) await detectCapabilities(site);
    const ratio = Math.max(1, Number(site.quotaRatio) || store.ratio || 500000);
    const rate = Math.max(0.0001, Number(site.exchangeRate) || 1);
    const errs = [];
    let sawUnlimited = false;

    if (site.accessToken || site.cookie) {
      try {
        const r = await proxyReq(origin + '/api/user/self', 'GET', userHeaders(site, origin));
        const d = r?.json?.data;
        if (r?.ok && d && typeof d === 'object' && (typeof d.quota === 'number' || typeof d.remain_quota === 'number')) {
          const rawQ = typeof d.quota === 'number' ? d.quota : d.remain_quota;
          site.balance = fmtNum((rawQ / ratio) * rate); site.balanceUpdatedAt = Date.now(); saveStore();
          if (!silent) toast(site.name + ' 余额：' + fmtBal(site));
          return true;
        }
        if (r?.status === 404) {
          for (const s2ep of ['/api/v1/auth/me', '/api/v1/user/profile']) {
            const sr = await proxyReq(origin + s2ep, 'GET', userHeaders(site, origin));
            const sd = sr?.json?.data;
            const su = sd?.user && typeof sd.user === 'object' ? sd.user : sd;
            const sb = typeof su?.balance === 'number' ? su.balance : (typeof sd?.balance === 'number' ? sd.balance : null);
            if (sr?.ok && sb !== null) {
              site.balance = fmtNum(sb * rate); site.balanceUpdatedAt = Date.now(); saveStore();
              if (!silent) toast(site.name + ' 余额：' + fmtBal(site));
              return true;
            }
            if (sr?.status === 401) { errs.push('登录令牌已过期，请点编辑重新获取'); break; }
          }
        } else if (r?.json?.message) errs.push(r.json.message);
        else if (r?.status === 401) errs.push('系统访问令牌或用户 ID 无效');
        else if (r?.corsBlocked) errs.push('该站限制跨域，请在「设置」填自己的免费代理（点 ? 说明书一键复制代码）'); else if (r?.status) errs.push('HTTP ' + r.status);
      } catch (e) { errs.push(e?.message || '网络异常'); }
    }

    const key = String(site.apiKey || '').trim();
    if (key) {
      try {
        const r = await proxyReq(origin + '/api/usage/token', 'GET', { Authorization: 'Bearer ' + key, Origin: origin, Referer: origin + '/' });
        const d = r?.json?.data;
        if (r?.ok && d && typeof d === 'object') {
          const avail = typeof d.total_available === 'number' ? d.total_available : (typeof d.remain_quota === 'number' ? d.remain_quota : null);
          if (d.unlimited_quota === true) {
            if (avail !== null && avail > 0 && avail < ratio * 100000) {
              site.balance = fmtNum((avail / ratio) * rate); site.balanceUpdatedAt = Date.now(); saveStore();
              if (!silent) toast(site.name + ' 余额：' + fmtBal(site));
              return true;
            }
            sawUnlimited = true;
          } else if (avail !== null && avail >= 0 && avail < ratio * 100000) {
            site.balance = fmtNum((avail / ratio) * rate); site.balanceUpdatedAt = Date.now(); saveStore();
            if (!silent) toast(site.name + ' 余额：' + fmtBal(site));
            return true;
          }
        }
      } catch {}

      try {
        const apiBase = getApiBase(site);
        const sub = await proxyReq(apiBase.replace(/\/v1$/i, '') + '/v1/dashboard/billing/subscription', 'GET', { Authorization: 'Bearer ' + key });
        const hard = Number(sub?.json?.hard_limit_usd);
        if (sub?.ok && sub.json?.success !== false && ['number','string'].includes(typeof sub.json?.hard_limit_usd) && String(sub.json.hard_limit_usd).trim() && Number.isFinite(hard) && hard >= 0) {
          if (hard >= 100000) sawUnlimited = true;
          else {
            let used = null;
            try {
              const end = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
              const start = new Date(Date.now() - 99 * 86400000).toISOString().slice(0, 10);
              const u = await proxyReq(apiBase.replace(/\/v1$/i, '') + '/v1/dashboard/billing/usage?start_date=' + start + '&end_date=' + end, 'GET', { Authorization: 'Bearer ' + key });
              const value = u?.json?.total_usage;
              if (u?.ok && u.json?.success !== false && ['number','string'].includes(typeof value) && String(value).trim() && Number.isFinite(+value) && +value >= 0) used = +value / 100;
            } catch {}
            if (used === null) {
              if (!silent) toast('用量查询失败，已保留原余额');
              return false;
            }
            site.balance = fmtNum(Math.max(0, hard - used) * rate); site.balanceUpdatedAt = Date.now(); saveStore();
            if (!silent) toast(site.name + ' 余额：' + fmtBal(site));
            return true;
          }
        }
      } catch {}
    }

    if (!silent) {
      toast(sawUnlimited ? '该 sk- 密钥未设限额，请在「编辑 → 余额/签到凭证」一键登录或填系统令牌' : (errs[0] || '请在「编辑 → 余额/签到凭证」登录或填写系统令牌 + 用户 ID'), 3600);
    }
    return false;
  }

  function visitCheckin(site) {
    const origin = getOrigin(site.url || site.apiBase);
    try {
      const url = new URL(site.checkinUrl || origin, origin || undefined);
      if (!/^https?:$/.test(url.protocol)) throw Error();
      window.open(url.href, '_blank', 'noopener');
    } catch { toast('请检查签到网址'); }
  }
  function manualCheckin(site, reason = '') {
    openModal({
      title: '手动签到',
      bodyHTML: '<p class="subtxt">' + esc(site.name) + ' · ' + esc(reason) + ' 在网站签到成功后，回来确认打卡。</p>',
      buttons: [
        { label: '去签到', onClick: () => { visitCheckin(site); return false; } },
        { label: '确认已签到', primary: true, onClick: () => {
          site.lastCheckinDate = todayKey(); site.lastCheckinAt = Date.now(); site.lastCheckinMsg = '手动打卡';
          saveStore(); render(); toast('已打卡');
        } },
      ],
    });
    return { ok: false, manual: true };
  }

  async function doCheckin(site, silent = false) {
    if (site.checkinType === 'none') { if (!silent) toast('该站点已设为无签到'); return { ok: false }; }
    const origin = getOrigin(site.url || site.apiBase);
    const hasCred = !!(site.accessToken || site.cookie);
    const customUrl = String(site.checkinUrl || '').trim();

    if (site.checkinType === 'auto' && origin && (hasCred || /^\/api\//i.test(customUrl))) {
      const eps = [];
      if (customUrl) eps.push(/^https?:\/\//i.test(customUrl) ? customUrl : origin + (customUrl.startsWith('/') ? '' : '/') + customUrl);
      eps.push(origin + '/api/user/checkin', origin + '/api/v1/user/checkin', origin + '/api/user/check_in', origin + '/api/user/sign');
      const seen = new Set(); let lastMsg = '';
      for (const ep of eps) {
        if (seen.has(ep)) continue; seen.add(ep);
        try {
          const r = await proxyReq(ep, 'POST', userHeaders(site, origin), {});
          const j = r?.json;
          const msg = String(j?.message || j?.msg || j?.data?.message || '').trim();
          const negative = /未签|尚未|失败|不能|不可|未完成|未成功|未开启|未启用|已关闭|\b(?:not|never|failed|failure|disabled|unsuccessful|error|unchecked)\b/i.test(msg);
          const already = /^(?:您|你|用户)?(?:今天|今日)?(?:已经|已)(?:成功)?签到(?:过|了)?[!！。.\s]*$|^(?:you(?:'ve| have)?\s+)?already (?:checked in|signed in)(?: today)?[!.\s]*$/i.test(msg);
          const success = j?.success === true || (j?.success == null && [0,200].includes(j?.code));
          if (r?.ok && j && !negative && (success || already)) {
            site.lastCheckinDate = todayKey(); site.lastCheckinAt = Date.now(); site.lastCheckinMsg = msg || (already ? '今日已签到' : '签到成功');
            saveStore(); void refreshCardBalance(site, true);
            if (!silent) toast(site.name + '：' + site.lastCheckinMsg);
            return { ok: true };
          }
          if (r?.status === 404 || r?.status === 405) continue;
          if (msg) lastMsg = msg;
          else if (r?.status === 403) lastMsg = '站点开启了人机验证，需打开网页手动签到';
          else if (r?.status === 401) lastMsg = '访问令牌或 Cookie 已失效';
          if (!r?.status || r.status === 429 || r.status >= 500) break;
        } catch (e) { lastMsg = e?.message || '请求失败'; }
      }
      if (!silent) return manualCheckin(site, lastMsg || '未能确认签到结果。');
      return { ok: false, manual: true };
    }

    if (silent) return { ok: false, manual: true };
    if (isDoneToday(site)) {
      if (confirm('今日已标记签到，要取消今日签到状态吗？')) { site.lastCheckinDate = ''; site.lastCheckinAt = 0; site.lastCheckinMsg = ''; saveStore(); render(); toast('已重置为待签到'); }
      return { ok: true };
    }
    return manualCheckin(site);
  }

  async function openModels(site) {
    const base = getApiBase(site), key = String(site.apiKey || site.accessToken || '').trim();
    if (!base) return toast('请先填写 API 地址');
    openModal({ title: site.name + ' · 可用模型', bodyHTML: '<div id="mod-wrap"><p class="subtxt" style="text-align:center;padding:20px 0">正在拉取模型列表…</p></div>', buttons: [{ label: '关闭' }] });
    let models = [], err = '';
    try {
      const r = await proxyReq(base + '/models', 'GET', key ? { Authorization: 'Bearer ' + key } : {});
      const list = Array.isArray(r?.json?.data) ? r.json.data : (Array.isArray(r?.json?.models) ? r.json.models : []);
      models = list.map(x => typeof x === 'string' ? x : String(x?.id || x?.name || '')).filter(Boolean).sort();
      if (models.length) { site.modelsCache = models.slice(0, 400); saveStore(); }
      else if (!r?.ok) err = r?.json?.error?.message || r?.json?.message || ('HTTP ' + (r?.status || 0));
    } catch (e) { err = e?.message || '网络失败'; }
    if (!models.length && Array.isArray(site.modelsCache) && site.modelsCache.length) { models = site.modelsCache; err = '在线拉取失败（' + err + '），当前显示缓存：'; }
    const wrap = $('mod-wrap'); if (!wrap) return;
    if (!models.length) { wrap.innerHTML = '<p class="subtxt" style="text-align:center;padding:18px 0">未获取到模型' + (err ? '：' + esc(err) : '') + '</p>'; return; }
    wrap.innerHTML = (err ? '<p class="subtxt">' + esc(err) + '</p>' : '') + '<p class="subtxt">共 ' + models.length + ' 个可用模型，点击可一键复制模型名</p><input id="mod-q" class="inp" placeholder="搜索模型，如 gemini / claude / gpt…"><div id="mod-list" class="mod-list"></div>';
    const draw = (q = '') => {
      const kw = q.trim().toLowerCase(), arr = kw ? models.filter(id => id.toLowerCase().includes(kw)) : models, listEl = $('mod-list');
      if (!listEl) return;
      listEl.innerHTML = arr.slice(0, 200).map(id => '<div class="mod-item"><span class="mod-id" title="' + esc(id) + '">' + esc(id) + '</span><button type="button" class="cpbtn" data-mc="' + esc(id) + '">复制</button></div>').join('') || '<p class="subtxt" style="text-align:center;padding:12px 0">无匹配模型</p>';
      listEl.querySelectorAll('[data-mc]').forEach(b => b.onclick = () => copyText(b.dataset.mc, '模型名'));
    };
    draw(''); $('mod-q').oninput = e => draw(e.target.value);
  }

  function openDetail(siteId) {
    const site = store.sites.find(s => s.id === siteId); if (!site) return;
    const done = isDoneToday(site);
    const chkDesc = site.checkinType === 'none' ? '无签到' : (site.lastCheckinAt ? fmtTime(site.lastCheckinAt) + (done ? ' · 已签' : '') : '今日待签到');
    const starSvg = '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.2 1 5.8L12 17l-5.2 2.7 1-5.8-4.3-4.2 5.9-.9Z"/></svg>';
    const pinSvg = '<svg viewBox="0 0 24 24"><path d="M12 17v5M7 4h10l-1.5 6 2.5 3H6l2.5-3L7 4Z"/></svg>';
    const refSvg = '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>';
    const modSvg = '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>';
    openModal({
      title: site.name,
      bodyHTML:
        '<div class="det-top">'
          + '<button type="button" class="chip' + (site.starred ? ' on' : '') + '" id="d-star">' + starSvg + '<span>' + (site.starred ? '已收藏' : '收藏') + '</span></button>'
          + '<button type="button" class="chip' + (site.pinned ? ' on' : '') + '" id="d-pin">' + pinSvg + '<span>' + (site.pinned ? '已置顶' : '置顶') + '</span></button>'
          + '<button type="button" class="chip" id="d-mod">' + modSvg + '<span>模型</span></button>'
          + '<button type="button" class="chip" id="d-bal"><span>余额 <b id="d-bal-v">' + esc(fmtBal(site)) + '</b></span>' + refSvg + '</button>'
        + '</div>'
        + '<div class="sheet">'
          + '<div class="srow"><span class="sk">网址</span><span class="sv">' + esc(site.url || '未填写') + '</span><button type="button" class="cpbtn" id="d-cp-url">复制</button></div>'
          + '<div class="srow"><span class="sk">API</span><span class="sv">' + esc(getApiBase(site) || '未填写') + '</span><button type="button" class="cpbtn" id="d-cp-api">复制</button></div>'
          + '<div class="srow"><span class="sk">密钥</span><span class="sv" id="d-key" title="点击切换明文">' + esc(maskKey(site.apiKey)) + '</span><button type="button" class="cpbtn" id="d-cp-key">复制</button></div>'
          + '<div class="srow"><span class="sk">分组</span><span class="sv plain">' + esc(site.group || '无分组') + '</span></div>'
          + (site.note ? '<div class="srow"><span class="sk">备注</span><span class="sv plain">' + esc(site.note) + '</span></div>' : '')
          + '<div class="srow"><span class="sk">签到</span><span class="sv plain">' + esc(chkDesc + (site.lastCheckinMsg ? ' · ' + site.lastCheckinMsg : '')) + '</span></div>'
        + '</div>',
      buttons: [
        { label: '打开首页', onClick: () => { const u = getOrigin(site.url || site.apiBase) || site.url; if (u) window.open(u, '_blank', 'noopener'); else toast('未填写网址'); } },
        { label: '编辑站点', primary: true, onClick: () => { closeModal(); openEditor(site.id); return false; } },
      ],
    });
    $('d-star').onclick = () => { site.starred = !site.starred; saveStore(); render(); openDetail(site.id); };
    $('d-pin').onclick = () => { site.pinned = !site.pinned; saveStore(); render(); openDetail(site.id); };
    $('d-mod').onclick = () => { closeModal(); void openModels(site); };
    $('d-bal').onclick = async () => { const b = $('d-bal'); b.classList.add('spin'); $('d-bal-v').textContent = '查询中…'; await refreshCardBalance(site, false); b.classList.remove('spin'); if ($('d-bal-v')) $('d-bal-v').textContent = fmtBal(site); };
    $('d-cp-url').onclick = () => copyText(site.url, '网址');
    $('d-cp-api').onclick = () => copyText(getApiBase(site), 'API 地址');
    $('d-cp-key').onclick = () => copyText(site.apiKey, '密钥');
    $('d-key').onclick = () => { if (!site.apiKey) return; const el = $('d-key'); el.textContent = el.dataset.show === '1' ? maskKey(site.apiKey) : site.apiKey; el.dataset.show = el.dataset.show === '1' ? '0' : '1'; };
  }

  function openEditor(siteId = null) {
    const editing = siteId ? store.sites.find(s => s.id === siteId) : null;
    const s = editing || { name: '', url: '', apiBase: '', apiKey: '', accessToken: '', userId: '', cookie: '', checkinType: 'auto', checkinUrl: '', currency: '¥', quotaRatio: 500000, exchangeRate: 1, balance: '', group: '', note: '' };
    const grpOpts = ['', ...store.groups];
    let chkVal = s.checkinType || 'auto';
    openModal({
      title: editing ? '编辑站点' : '添加站点',
      bodyHTML:
        '<div class="seg"><button type="button" class="active" data-et="basic">基本信息</button><button type="button" data-et="auth">余额 / 签到凭证</button></div>'
        + '<div class="pane" id="ep-basic">'
          + '<div class="g2"><label class="fld"><span>站点名称</span><input id="e-name" class="inp" placeholder="如：主力中转" value="' + esc(s.name) + '"></label><label class="fld"><span>分组</span><select id="e-grp" class="sel">' + grpOpts.map(g => '<option value="' + esc(g) + '"' + (s.group === g ? ' selected' : '') + '>' + esc(g || '无分组') + '</option>').join('') + '</select></label></div>'
          + '<label class="fld"><span>站点网址</span><input id="e-url" class="inp" placeholder="https://example.com" value="' + esc(s.url) + '"></label>'
          + '<label class="fld"><span>API 地址（留空自动补 /v1）</span><input id="e-api" class="inp" placeholder="https://api.example.com/v1" value="' + esc(s.apiBase) + '"></label>'
          + '<label class="fld"><span>API 密钥（sk-...）</span><input id="e-key" class="inp" placeholder="用于查模型与一键复制" value="' + esc(s.apiKey) + '"></label>'
          + '<div class="g3"><label class="fld"><span>符号</span><input id="e-cur" class="inp" value="' + esc(s.currency || '¥') + '" placeholder="¥"></label><label class="fld"><span>余额</span><input id="e-bal" class="inp" value="' + esc(s.balance || '') + '" placeholder="自动或手填"></label><label class="fld"><span>汇率倍率</span><input id="e-exr" type="number" step="any" class="inp" value="' + esc(String(s.exchangeRate || 1)) + '" placeholder="1"></label></div>'
          + '<div class="fld"><span>签到方式</span><div class="seg s3" id="e-chk-seg"><button type="button" data-chk="auto" class="' + (chkVal === 'auto' ? 'active' : '') + '">自动签到</button><button type="button" data-chk="manual" class="' + (chkVal === 'manual' ? 'active' : '') + '">手动打卡</button><button type="button" data-chk="none" class="' + (chkVal === 'none' ? 'active' : '') + '">无签到</button></div></div>'
          + '<label class="fld"><span>备注</span><input id="e-note" class="inp" placeholder="如：充值9折 / 纯公益生图" value="' + esc(s.note) + '"></label>'
        + '</div>'
        + '<div class="pane" id="ep-auth" hidden>'
          + '<div class="box"><div style="font-size:12px;font-weight:600">账号一键获取凭证与余额</div><div class="g2"><input id="e-lu" class="inp" placeholder="用户名 / 邮箱" autocomplete="off"><input id="e-lp" type="password" class="inp" placeholder="密码（不保存）" autocomplete="off"></div><button type="button" id="e-login" class="mbtn" style="padding:8px">一键登录获取</button></div>'
          + '<label class="fld"><span>系统访问令牌（Access Token）</span><input id="e-tok" class="inp" placeholder="站点个人设置生成，或 Sub2API 登录 Token" value="' + esc(s.accessToken || '') + '"></label>'
          + '<div class="g2"><label class="fld"><span>用户 ID</span><input id="e-uid" class="inp" placeholder="如 1234" value="' + esc(s.userId || '') + '"></label><label class="fld"><span>单价额度</span><input id="e-rat" type="number" class="inp" value="' + esc(String(s.quotaRatio || 500000)) + '"></label></div>'
          + '<label class="fld"><span>Cookie（可选）</span><input id="e-ck" class="inp" placeholder="session=..." value="' + esc(s.cookie || '') + '"></label>'
          + '<label class="fld"><span>自定义签到地址（可选）</span><input id="e-chku" class="inp" placeholder="/api/user/checkin 或签到网页" value="' + esc(s.checkinUrl || '') + '"></label>'
          + '<p class="subtxt">若站点开启了登录人机验证，可先在浏览器手动登录，再复制个人令牌或 Cookie 填到这里。</p>'
        + '</div>'
        + (editing ? '<button type="button" id="e-del" style="border:0;background:transparent;color:#d95360;font-size:12px;padding:4px 0;cursor:pointer;align-self:center">删除此站点</button>' : ''),
      buttons: [
        { label: '取消' },
        {
          label: '保存', primary: true, onClick: () => {
            const name = $('e-name').value.trim(), url = $('e-url').value.trim(), apiBase = $('e-api').value.trim();
            if (!name && !url && !apiBase) { toast('请至少填写站点名称或网址'); return false; }
            const finalName = name || getOrigin(url || apiBase).replace(/^https?:\/\//, '') || '未命名站点';
            const exr = Math.max(0.0001, Number($('e-exr').value) || 1);
            const next = {
              ...(editing || { id: uid(), createdAt: Date.now(), pinned: false, starred: false, lastCheckinAt: 0, lastCheckinDate: '', lastCheckinMsg: '', modelsCache: [] }),
              name: finalName.slice(0, 40), url: url || (apiBase ? getOrigin(apiBase) : ''), apiBase: apiBase || (url ? getOrigin(url) + '/v1' : ''),
              apiKey: $('e-key').value.trim(), currency: $('e-cur').value.trim().slice(0, 4) || '¥', balance: $('e-bal').value.trim(),
              group: $('e-grp').value.trim(), checkinType: chkVal, note: $('e-note').value.trim().slice(0, 120),
              accessToken: $('e-tok').value.trim(), userId: $('e-uid').value.trim(), quotaRatio: Math.max(1, Number($('e-rat').value) || 500000),
              exchangeRate: exr, rateCustom: Math.abs(exr - 1) > 1e-6 || !!editing?.rateCustom, checkinUrl: $('e-chku').value.trim(), cookie: $('e-ck').value.trim(),
            };
            if (editing) Object.assign(editing, next); else store.sites.unshift(next);
            saveStore(); render(); toast(editing ? '已保存' : '已添加站点');
            void (async () => { const t = editing || next; if (!editing) await detectCapabilities(t); if (t.apiKey || t.accessToken || t.cookie) { await queryBalance(t, true); render(); } })();
          }
        },
      ],
    });
    document.querySelectorAll('[data-et]').forEach(btn => btn.onclick = () => {
      const tab = btn.dataset.et;
      document.querySelectorAll('[data-et]').forEach(x => x.classList.toggle('active', x === btn));
      $('ep-basic').hidden = tab !== 'basic'; $('ep-auth').hidden = tab !== 'auth';
    });
    document.querySelectorAll('#e-chk-seg [data-chk]').forEach(btn => btn.onclick = () => {
      chkVal = btn.dataset.chk;
      document.querySelectorAll('#e-chk-seg [data-chk]').forEach(x => x.classList.toggle('active', x === btn));
    });
    $('e-login').onclick = async () => {
      const u = $('e-lu').value.trim(), pw = $('e-lp').value, o = getOrigin($('e-url').value || $('e-api').value);
      if (!o) return toast('请先在「基本信息」填写站点网址');
      if (!u || !pw) return toast('请输入用户名/邮箱和密码');
      $('e-login').disabled = true; $('e-login').textContent = '登录获取中…';
      try {
        const res = await loginFetchCreds(o, u, pw);
        if (res.panelOrigin && res.panelOrigin !== o) $('e-url').value = res.panelOrigin;
        if (res.userId) $('e-uid').value = res.userId;
        if (res.accessToken) $('e-tok').value = res.accessToken;
        if (res.cookie) $('e-ck').value = res.cookie;
        const exr = Math.max(0.0001, Number($('e-exr').value) || 1);
        if (typeof res.balance === 'number' && Number.isFinite(res.balance)) $('e-bal').value = fmtNum(res.balance * exr);
        else if (res.quota !== null) $('e-bal').value = fmtNum((res.quota / Math.max(1, Number($('e-rat').value) || 500000)) * exr);
        $('e-lp').value = ''; toast('获取成功！点底部「保存」即可生效');
      } catch (e) {
        const msg = String(e?.message || '登录失败');
        toast(/turnstile|captcha/i.test(msg) ? '该站开启了人机验证，请网页登录后粘贴 Token 或 Cookie' : msg, 3600);
      } finally { $('e-login').disabled = false; $('e-login').textContent = '一键登录获取'; }
    };
    if ($('e-del') && editing) $('e-del').onclick = () => {
      if (!confirm('确定删除「' + editing.name + '」吗？')) return;
      store.sites = store.sites.filter(x => x.id !== editing.id); saveStore(); closeModal(); render(); toast('已删除站点');
    };
  }

  function openGuide() {
    openModal({
      title: 'RibbonKey 使用说明书 🎀',
      bodyHTML:
        '<div class="guide-sec"><h4><span class="guide-num">1</span>快速添加与批量导入</h4>'
          + '<p>点右上角 <b>+ 记一站</b> 添加单个站点；如果你之前在备忘录存了一堆站子，点顶栏 <b>↓ 导入</b> → <b>批量粘贴导入</b>，每行粘贴一条（如 <code>主力站 https://api.xxx.com sk-xxx 备注</code>），会自动识别名称、网址和密钥。</p></div>'
        + '<div class="guide-sec"><h4><span class="guide-num">2</span>怎么查真实账户余额？</h4>'
          + '<p>兼容 <b>New-API / One-API / Veloera / Rix-API</b> 与 <b>Sub2API</b> 主流中转站。光有聊天用的 <code>sk-</code> 密钥通常读不到总余额，进「编辑 → 余额/签到凭证」任选一种方式即可：</p>'
          + '<ul><li><b>系统访问令牌（推荐）</b>：在中转站「个人设置」生成 Access Token，连同用户 ID 填进来。</li>'
          + '<li><b>账号一键登录</b>：没有系统令牌的站，输入站点用户名/邮箱与密码点获取（密码不保存）。</li>'
          + '<li><b>开了人机验证的站</b>：在电脑浏览器手动登录后，按 F12 复制个人 Token 填入即可。</li>'
          + '<li><b>非 1:1 汇率站</b>：默认自动读站点汇率，也可在编辑页手动改「汇率倍率」（如 <code>7.2</code>、<code>0.5</code>）。</li></ul></div>'
        + '<div class="guide-sec"><h4><span class="guide-num">3</span>遇到跨域限制？3 步免费自建个人代理</h4>'
          + '<p>本站为纯静态页面，默认由你的浏览器<b>直接请求中转站</b>。大部分站点可直接查余额与签到；如果个别站提示「限制跨域」，只需 1 分钟用 Cloudflare Pages 建一个免费转发地址（每天 10 万次免费）：</p>'
          + '<ul><li>① 点下方按钮复制代码，保存成名为 <code>_worker.js</code> 的文件（放进一个空文件夹里）。</li>'
          + '<li>② 打开 <b>dash.cloudflare.com</b> → Workers 和 Pages → 创建 → Pages → 上传资产，把那个文件夹拖进去部署，得到 <code>https://xxx.pages.dev</code>。</li>'
          + '<li>③ 回到本站 <b>⚙ 设置 → 余额/签到代理地址</b>，填入 <code>https://xxx.pages.dev</code>（不带末尾斜杠）保存即可！</li></ul>'
          + '<button type="button" class="mbtn" id="g-copy-proxy" style="margin-top:4px;padding:7px 10px;font-size:12px">一键复制 _worker.js 代理代码</button></div>'
        + '<div class="guide-sec"><h4><span class="guide-num">4</span>手账配色、备份与隐私安全</h4>'
          + '<ul><li>顶栏 <b>调色盘图标</b> 可随时切换 5 套手账配色（草莓丝带 / 芋泥薰衣草 / 焦糖布丁 / 薄荷奶绿 / 丝绒夜语）。</li>'
          + '<li>所有站点与密钥<b>仅存在你自己的浏览器本地</b>，无任何后台数据库，完全独立隔离。</li>'
          + '<li>换设备前点顶栏 <b>↑ 导出</b> 存一份 JSON 备份；iPhone Safari 点「分享 → 添加到主屏幕」即可当独立 App 使用。</li></ul></div>',
      buttons: [{ label: '我知道啦', primary: true }],
    });
    const cp = $('g-copy-proxy');
    if (cp) cp.onclick = () => copyText(SELF_PROXY_CODE, ' _worker.js 代理代码');
  }
  function openThemePicker() {
    openModal({
      title: '切换配色风格',
      bodyHTML: '<div class="theme-grid">' + THEMES.map(t => '<button type="button" class="th-opt' + (store.theme === t.id ? ' active' : '') + '" data-th="' + t.id + '"><span class="th-dot" style="background:' + t.swatch + '"></span><span>' + t.name + '</span></button>').join('') + '</div><p class="subtxt" style="text-align:center">配色会自动保存在本机浏览器，下次打开保持不变。</p>',
      buttons: [{ label: '完成', primary: true }],
    });
    document.querySelectorAll('[data-th]').forEach(b => b.onclick = () => {
      applyTheme(b.dataset.th);
      document.querySelectorAll('[data-th]').forEach(x => x.classList.toggle('active', x === b));
    });
  }

  function openGroupManager() {
    openModal({
      title: '管理自定义分组',
      bodyHTML: '<div style="display:flex;gap:8px"><input id="g-new" class="inp" placeholder="如：生图 / 公益 / 主力"><button type="button" id="g-add" class="mbtn primary" style="flex:none;padding:0 16px">添加</button></div>' + (store.groups.length ? '<div class="sheet">' + store.groups.map(g => '<div class="srow"><span class="sv plain">' + esc(g) + '</span><button type="button" class="cpbtn" data-gdel="' + esc(g) + '" style="color:#d95360">删除</button></div>').join('') + '</div>' : '<p class="subtxt" style="text-align:center">还没有自定义分组</p>'),
      buttons: [{ label: '完成' }],
    });
    $('g-add').onclick = () => { const v = $('g-new').value.trim().slice(0, 16); if (!v) return; if (!store.groups.includes(v)) { store.groups.push(v); saveStore(); } render(); openGroupManager(); };
    document.querySelectorAll('[data-gdel]').forEach(b => b.onclick = () => {
      const g = b.dataset.gdel; store.groups = store.groups.filter(x => x !== g);
      store.sites.forEach(s => { if (s.group === g) s.group = ''; });
      if (filter === 'g:' + g) filter = 'all'; saveStore(); render(); openGroupManager();
    });
  }

  function openBatchPaste() {
    const grpOpts = ['', ...store.groups];
    openModal({
      title: '批量粘贴导入',
      bodyHTML: '<p class="subtxt">每行一个站点，自动识别网址和 <code>sk-</code> 密钥：<br>例：<code>公益站 https://api.xxx.com sk-abc123 可生图</code></p><textarea id="bp-txt" class="txa" rows="7" placeholder="粘贴你的中转站列表，每行一条…"></textarea><div class="g2"><label class="fld"><span>统一分组</span><select id="bp-grp" class="sel">' + grpOpts.map(g => '<option value="' + esc(g) + '">' + esc(g || '无分组') + '</option>').join('') + '</select></label><label class="fld"><span>默认签到</span><select id="bp-chk" class="sel"><option value="auto">自动识别</option><option value="manual">手动打卡</option><option value="none">无签到</option></select></label></div>',
      buttons: [
        { label: '取消' },
        {
          label: '解析并导入', primary: true, onClick: () => {
            const raw = $('bp-txt').value.trim(); if (!raw) { toast('请先粘贴内容'); return false; }
            if (/^[\[{]/.test(raw)) {
              try {
                const j = JSON.parse(raw);
                return importBackup(j);
              } catch { toast('JSON 格式无效'); return false; }
            }
            const grp = $('bp-grp').value.trim(), chk = $('bp-chk').value; let added = 0;
            const seen = new Set(store.sites.map(identity)); let skipped = 0;
            for (const line of raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean)) {
              const um = line.match(/https?:\/\/[^\s|,;，；]+/i), km = line.match(/\b(?:sk|ak|pk|rk|key)-[A-Za-z0-9._-]{8,}/i);
              const rawUrl = um ? um[0].replace(/[),.;，。；]+$/, '') : '', apiKey = km ? km[0] : '';
              if (!rawUrl && !apiKey) continue;
              const origin = getOrigin(rawUrl), apiBase = /\/v1(?:beta)?\b/i.test(rawUrl) ? rawUrl.replace(/\/+$/, '') : (origin ? origin + '/v1' : '');
              let rest = line; if (rawUrl) rest = rest.replace(rawUrl, ' '); if (apiKey) rest = rest.replace(apiKey, ' ');
              const parts = rest.split(/[|｜\t,，;；]+/).map(x => x.trim()).filter(Boolean);
              let name = '', note = '';
              if (parts.length >= 2) { name = parts[0]; note = parts.slice(1).join(' '); }
              else if (parts.length === 1) { const ws = parts[0].split(/\s+/); name = ws[0]; note = ws.slice(1).join(' '); }
              if (!name) name = origin.replace(/^https?:\/\//, '').split('/')[0] || '中转站';
              const candidate = {
                id: uid(), name: name.slice(0, 40), url: origin || rawUrl, apiBase, apiKey, accessToken: '', userId: '', cookie: '',
                checkinType: chk === 'auto' && isKnownNoCheckin(origin || rawUrl) ? 'none' : chk, checkinDetected: isKnownNoCheckin(origin || rawUrl) ? 'no' : '',
                checkinUrl: '', currency: '¥', quotaRatio: 500000, exchangeRate: 1, balance: '', group: grp, note: note.slice(0, 120),
                pinned: false, starred: false, lastCheckinAt: 0, lastCheckinDate: '', lastCheckinMsg: '', modelsCache: [], createdAt: Date.now(),
              };
              const key = identity(candidate);
              if (seen.has(key)) { skipped++; continue; }
              seen.add(key); store.sites.unshift(candidate);
              added++;
            }
            if (!added) { toast(skipped ? '站点已存在，未重复导入' : '未识别到有效网址或 sk- 密钥'); return false; }
            saveStore(); render(); toast('已导入 ' + added + ' 个站点，后台识别余额与签到中…');
            void (async () => { for (const s of store.sites.slice(0, added)) { await detectCapabilities(s); if (s.apiKey) await queryBalance(s, true); } render(); })();
          }
        },
      ],
    });
  }

  function exportJson() {
    if (!confirm('JSON 备份含明文 API Key、访问令牌、Cookie 和代理地址。请仅保存在自己的设备上，切勿公开分享。继续导出？')) return;
    const blob = new Blob([JSON.stringify({ ribbonKey: 1, theme: store.theme, proxyUrl: store.proxyUrl, ratio: store.ratio, exportedAt: new Date().toISOString(), groups: store.groups, sites: store.sites }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'ribbonkey-backup-' + todayKey() + '.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500); toast('已导出 ' + store.sites.length + ' 个站点备份');
  }

  function findNestedContainer(obj, depth = 0) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || depth > 3) return null;
    if (Array.isArray(obj.sites) && obj.sites.length) return obj;
    for (const k of Object.keys(obj)) {
      const v = obj[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const hit = findNestedContainer(v, depth + 1);
        if (hit) return hit;
      }
    }
    return null;
  }

  function identity(s) {
    const clean = v => String(v || '').trim().replace(/\/+$/, '');
    return JSON.stringify([clean(s.url), clean(s.apiBase), clean(s.name), clean(s.checkinUrl), s.apiKey || '', s.userId || '', s.accessToken || '', s.cookie || '']);
  }
  function importBackup(j) {
    const stats = { skipped: 0, restored: false };
    const added = importParsedJson(j, stats);
    if (!added && !stats.skipped && !stats.restored) { toast('未找到可导入的站点或设置'); return false; }
    toast('新增 ' + added + ' 个站点' + (stats.skipped ? '，跳过重复 ' + stats.skipped + ' 个' : '') + (stats.restored ? '，设置已恢复' : ''));
  }
  function importParsedJson(j, stats = { skipped: 0 }) {
    if (!j || typeof j !== 'object') return 0;
    if (j.ribbonKey === 1 && Array.isArray(j.sites)) {
      if (THEMES.some(t => t.id === j.theme)) { applyTheme(j.theme, false); stats.restored = true; }
      if (Number.isFinite(j.ratio) && j.ratio > 0) { store.ratio = j.ratio; stats.restored = true; }
      if (typeof j.proxyUrl === 'string' && j.proxyUrl !== store.proxyUrl) {
        const proxy = j.proxyUrl.trim();
        if ((!proxy || /^https:\/\/[^\s]+$/i.test(proxy)) && confirm(proxy
          ? '恢复代理后，所有站点的请求和凭证都会经过以下地址。仅在确认是自己的代理时允许：\n' + proxy
          : '备份未设置代理，是否清空当前代理？')) {
          store.proxyUrl = proxy; stats.restored = true;
        }
      }
    }
    const nested = Array.isArray(j) ? null : findNestedContainer(j);
    const rawGroups = [].concat(
      Array.isArray(j.groups) ? j.groups : [],
      Array.isArray(nested?.groups) ? nested.groups : []
    );
    rawGroups.forEach(g => { const s = String(g || '').trim(); if (s && !store.groups.includes(s)) store.groups.push(s); });

    let arr = [];
    if (Array.isArray(j)) arr = j;
    else if (Array.isArray(nested?.sites) && nested.sites.length) arr = nested.sites;
    else if (Array.isArray(j.accounts) && j.accounts.length) arr = j.accounts;
    else if (Array.isArray(j.items) && j.items.length) arr = j.items;
    else {
      const presets = j.api?.presets || j.state?.api?.presets || j.presets;
      if (Array.isArray(presets) && presets.length) arr = presets;
    }

    const seen = new Set(store.sites.map(identity));
    let added = 0;
    arr.forEach(raw => {
      if (!raw || typeof raw !== 'object') return;
      const name = String(raw.name || raw.title || raw.label || '').trim();
      const url = String(raw.url || raw.siteUrl || raw.site_url || raw.homepage || raw.endpoint || '').trim();
      const apiBase = String(raw.apiBase || raw.api_base || raw.api || raw.baseUrl || raw.base_url || raw.endpoint || '').trim();
      if (!name && !url && !apiBase) return;
      const origin = getOrigin(url || apiBase);
      const candidate = {
        id: uid(),
        name: (name || origin.replace(/^https?:\/\//, '') || '导入站点').slice(0, 40),
        url: url || origin,
        apiBase: apiBase || (origin ? origin + '/v1' : ''),
        apiKey: String(raw.apiKey || raw.api_key || raw.key || raw.token || '').trim(),
        accessToken: String(raw.accessToken || raw.access_token || '').trim(),
        userId: String(raw.userId || raw.user_id || '').trim(),
        cookie: String(raw.cookie || '').trim(),
        checkinType: ['auto', 'manual', 'none'].includes(raw.checkinType) ? raw.checkinType : (raw.hasCheckin === false ? 'none' : 'auto'),
        checkinDetected: String(raw.checkinDetected || ''),
        checkinUrl: String(raw.checkinUrl || raw.checkin_url || '').trim(),
        currency: String(raw.currency || '¥').slice(0, 4) || '¥',
        quotaRatio: Math.max(1, Number(raw.quotaRatio) || 500000),
        exchangeRate: Math.max(0.0001, Number(raw.exchangeRate) || 1),
        rateCustom: !!raw.rateCustom,
        balance: String(raw.balance ?? '').trim(),
        group: String(raw.group || '').trim(),
        note: String(raw.note || raw.remark || '').trim().slice(0, 120),
        pinned: !!raw.pinned,
        starred: !!raw.starred,
        lastCheckinAt: Number(raw.lastCheckinAt) || 0,
        lastCheckinDate: String(raw.lastCheckinDate || ''),
        lastCheckinMsg: String(raw.lastCheckinMsg || ''),
        modelsCache: Array.isArray(raw.modelsCache) ? raw.modelsCache : [],
        createdAt: Number(raw.createdAt) || Date.now(),
      };
      const key = identity(candidate);
      if (seen.has(key)) { stats.skipped++; return; }
      seen.add(key); store.sites.push(candidate);
      added++;
    });
    if (added || stats.restored || rawGroups.length) { saveStore(); render(); }
    if (added) setTimeout(() => void autoRefreshBalances(false), 250);
    return added;
  }

  function readFileText(f) {
    if (f && typeof f.text === 'function') return f.text();
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.onerror = () => reject(r.error || new Error('read failed'));
      r.readAsText(f);
    });
  }

  let fileInputEl = null;
  function getFileInput() {
    if (!fileInputEl) {
      fileInputEl = document.createElement('input');
      fileInputEl.type = 'file';
      fileInputEl.accept = '.json,application/json,text/plain';
      fileInputEl.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;width:1px;height:1px';
      document.body.appendChild(fileInputEl);
    }
    return fileInputEl;
  }

  function importJsonFile() {
    const inp = getFileInput();
    inp.value = '';
    inp.onchange = async () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      try {
        const text = (await readFileText(f)).replace(/^\uFEFF/, '').trim();
        const j = JSON.parse(text);
        importBackup(j);
      } catch {
        toast('备份文件格式无效，请确认是 JSON 备份文件');
      } finally {
        inp.value = '';
      }
    };
    inp.click();
  }

  function openImportMenu() {
    openModal({
      title: '导入站点',
      bodyHTML: '<button type="button" class="mbtn primary" id="im-file">从 JSON 备份文件导入</button><button type="button" class="mbtn" id="im-paste">批量粘贴文本 / JSON 导入</button><p class="subtxt" style="text-align:center">支持导入 RibbonKey 或常见中转站工具导出的 JSON 备份，也可以直接粘贴备忘录里的中转站列表。</p>',
      buttons: [{ label: '取消' }],
    });
    $('im-paste').onclick = () => { closeModal(); openBatchPaste(); };
    $('im-file').onclick = () => { importJsonFile(); setTimeout(closeModal, 120); };
  }

  async function runBatchCheckin() {
    const pending = store.sites.filter(s => s.checkinType !== 'none' && !isDoneToday(s));
    if (!pending.length) return toast('今日所有可签到站点都已完成啦！');
    const autoList = pending.filter(s => s.checkinType === 'auto' && (s.accessToken || s.cookie || /^\/api\//i.test(String(s.checkinUrl || ''))));
    const manualList = pending.filter(s => !autoList.includes(s));
    let ok = 0, fail = [];
    for (let i = 0; i < autoList.length; i++) {
      toast('一键签到中 (' + (i + 1) + '/' + autoList.length + ')：' + autoList[i].name);
      const r = await doCheckin(autoList[i], true);
      if (r.ok) ok++; else if (!r.noCheckin) fail.push(autoList[i]);
    }
    render();
    const needManual = [...fail, ...manualList];
    if (!needManual.length) return toast('一键签到完成！成功 ' + ok + ' 个站点');
    openModal({
      title: '待手动签到 (' + needManual.length + ')',
      bodyHTML: (ok ? '<p class="subtxt">已自动签到成功 ' + ok + ' 个站点。以下站点需网页手动打卡：</p>' : '<p class="subtxt">以下待签到站点未配置自动令牌（或需人机验证），点「去签到」打开网站，签到成功后再点「打卡」：</p>') + '<div class="sheet">' + needManual.map(s => '<div class="srow"><span class="sv plain"><b>' + esc(s.name) + '</b>' + (s.note ? '<br><span style="font-size:11px;opacity:.65">' + esc(s.note) + '</span>' : '') + '</span><button type="button" class="cpbtn" data-mo="' + esc(s.id) + '">去签到</button><button type="button" class="cpbtn" data-md="' + esc(s.id) + '">打卡</button></div>').join('') + '</div>',
      buttons: [{ label: '完成', primary: true }],
    });
    document.querySelectorAll('[data-mo]').forEach(b => b.onclick = () => {
      const s = store.sites.find(x => x.id === b.dataset.mo); if (!s) return;
      visitCheckin(s);
    });
    document.querySelectorAll('[data-md]').forEach(b => b.onclick = () => {
      const s = store.sites.find(x => x.id === b.dataset.md); if (!s) return;
      s.lastCheckinDate = todayKey(); s.lastCheckinAt = Date.now(); s.lastCheckinMsg = '手动打卡';
      saveStore(); b.textContent = '已打卡'; b.disabled = true; render();
    });
  }

  function openSettings() {
    openModal({
      title: '设置',
      bodyHTML:
        '<button type="button" class="mbtn primary" id="s-checkall">一键检测全部站点（余额 + 有无签到）</button>'
        + '<button type="button" class="mbtn" id="s-theme">切换配色风格（5 套主题）</button>'
        + '<button type="button" class="mbtn" id="s-grp">管理自定义分组（' + store.groups.length + ' 个）</button>'
        + '<button type="button" class="mbtn" id="s-batch">' + (batchMode ? '退出批量管理' : '进入批量管理模式') + '</button>'
        + '<button type="button" class="mbtn" id="s-guide">查看使用说明书</button>'
        + '<div class="box"><label class="fld"><span>余额/签到代理地址（可选，遇到跨域站时填你的 *.pages.dev）</span><div style="display:flex;gap:6px"><input id="s-proxy" class="inp" placeholder="https://xxx.pages.dev" value="' + esc(store.proxyUrl) + '"><button type="button" id="s-psave" class="mbtn" style="flex:none;padding:0 14px">保存</button></div></label></div>'
        + '<p class="subtxt" style="text-align:center">本站为纯静态隐私应用，默认浏览器直连；遇到跨域限制的站可点「使用说明书」一键复制代码免费部署个人代理。所有数据仅存于你的本机浏览器。</p>',
      buttons: [{ label: '关闭' }],
    });
    $('s-checkall').onclick = async () => {
      closeModal(); if (!store.sites.length) return toast('还没有站点');
      let ok = 0, noChk = 0;
      for (let i = 0; i < store.sites.length; i++) {
        const s = store.sites[i]; toast('检测中 (' + (i + 1) + '/' + store.sites.length + ')：' + s.name);
        if (await detectCapabilities(s) === 'no') noChk++;
        if ((s.apiKey || s.accessToken || s.cookie) && await queryBalance(s, true)) ok++;
      }
      render(); toast('检测完成：余额成功 ' + ok + ' 个' + (noChk ? '，自动识别无签到 ' + noChk + ' 个' : ''));
    };
    $('s-theme').onclick = () => { closeModal(); openThemePicker(); };
    $('s-grp').onclick = () => { closeModal(); openGroupManager(); };
    $('s-batch').onclick = () => { batchMode = !batchMode; picked.clear(); closeModal(); render(); };
    $('s-guide').onclick = () => { closeModal(); openGuide(); };
    $('s-psave').onclick = () => { store.proxyUrl = $('s-proxy').value.trim().replace(/\/+$/, ''); saveStore(); toast(store.proxyUrl ? '已保存自定义代理' : '已清空，恢复浏览器直连模式'); };
  }

  const WASHI_COLORS = ['#f9c6d4', '#d7ccf8', '#fce0ae', '#beebd9', '#c5e2fa'];
  function washiFor(id) {
    let h = 0; const str = String(id || '');
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    return WASHI_COLORS[h % WASHI_COLORS.length];
  }

  let shellMounted = false;
  const shownCards = new Set();
  let stampedIds = new Set();

  async function refreshCardBalance(site, silent) {
    const type = site.checkinType;
    const ok = await queryBalance(site, silent);
    if (type !== site.checkinType) {
      render();
    } else if (ok) {
      const card = Array.from($('rk-list').querySelectorAll('.card')).find(el => el.dataset.id === site.id);
      const label = card?.querySelector('.c-bal');
      const value = fmtBal(site);
      if (label && label.textContent !== value) label.textContent = value;
    }
    return ok;
  }
  function mountShell() {
    if (shellMounted) return;
    shellMounted = true;
    $('app').innerHTML =
      '<header class="nav">'
        + '<div class="brand">'
          + '<div class="brand-kicker"><span>🎀</span><span>丝带钥匙本</span></div>'
          + '<h1 class="brand-title">RibbonKey</h1>'
        + '</div>'
        + '<div class="nav-right">'
          + '<div class="nav-primary">'
            + '<button type="button" class="nav-pill" id="btn-guide">说明书</button>'
            + '<button type="button" class="nav-pill primary" id="fab-add">+ 记一站</button>'
          + '</div>'
          + '<div class="nav-tools">'
            + '<button type="button" class="ibtn" id="btn-theme" title="手账配色"><svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H12a2 2 0 0 1 0-4h6.5A2.5 2.5 0 0 0 21 9.5 6.5 6.5 0 0 0 14.5 3H12Z"/><circle cx="7.5" cy="10.5" r=".8" fill="currentColor"/><circle cx="10.5" cy="7.5" r=".8" fill="currentColor"/><circle cx="15.5" cy="7.5" r=".8" fill="currentColor"/></svg></button>'
            + '<button type="button" class="ibtn" id="btn-imp" title="导入站点"><svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg></button>'
            + '<button type="button" class="ibtn" id="btn-exp" title="导出备份"><svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>'
            + '<button type="button" class="ibtn" id="btn-set" title="设置"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></button>'
          + '</div>'
        + '</div>'
      + '</header>'
      + '<section class="stamp-card" id="rk-stamps"></section>'
      + '<div class="controls">'
        + '<nav class="tabs" id="rk-tabs"></nav>'
        + '<div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="q-in" placeholder="翻找站点…" autocomplete="off"></div>'
      + '</div>'
      + '<div class="grp-rail" id="rk-grps"></div>'
      + '<main class="list" id="rk-list"></main>'
      + '<div id="rk-batch"></div>'
      + '<footer class="foot">长按卡片可批量管理 · 所有数据仅保存在你的本机浏览器</footer>';

    $('btn-guide').onclick = openGuide;
    $('btn-theme').onclick = openThemePicker;
    $('btn-exp').onclick = exportJson;
    $('btn-imp').onclick = openImportMenu;
    $('btn-set').onclick = openSettings;
    $('fab-add').onclick = () => openEditor(null);

    let composing = false;
    const qIn = $('q-in');
    qIn.addEventListener('compositionstart', () => { composing = true; });
    qIn.addEventListener('compositionend', () => { composing = false; query = qIn.value; if (batchMode) render(); else renderListOnly(); });
    qIn.addEventListener('input', () => { if (!composing) { query = qIn.value; if (batchMode) render(); else renderListOnly(); } });
  }

  function getVisibleSites() {
    const q = query.trim().toLowerCase();
    return store.sites.filter(s => {
      if (filter === 'has' && s.checkinType === 'none') return false;
      if (filter === 'none' && s.checkinType !== 'none') return false;
      if (filter === 'todo' && (s.checkinType === 'none' || isDoneToday(s))) return false;
      if (filter === 'done' && (s.checkinType === 'none' || !isDoneToday(s))) return false;
      if (filter.startsWith('g:') && s.group !== filter.slice(2)) return false;
      if (q && !(s.name + ' ' + s.note + ' ' + s.url + ' ' + s.apiBase + ' ' + s.group).toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.starred ? 1 : 0) - (a.starred ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0));
  }

  function renderListOnly() {
    const sites = store.sites, total = sites.length, visible = getVisibleSites();
    const listEl = $('rk-list');
    if (!listEl) return;

    listEl.innerHTML = visible.length
      ? visible.map((s, idx) => {
          const done = isDoneToday(s);
          const chkLbl = s.checkinType === 'none' ? '无签到' : (done ? '已签 ♥' : '打卡 ♡');
          const chkCls = s.checkinType === 'none' ? ' chk-none' : (done ? ' chk-done' : '');
          const hostTxt = getOrigin(s.url || s.apiBase).replace(/^https?:\/\//, '') || s.url || '未填网址';
          const isPicked = batchMode && picked.has(s.id);
          const motion = shownCards.has(s.id) ? 'animation:none' : 'animation-delay:' + Math.min(idx, 8) * 20 + 'ms';
          shownCards.add(s.id);
          return '<article class="card' + (isPicked ? ' picked' : '') + '" data-id="' + esc(s.id) + '" style="' + motion + '">'
            + '<div class="washi" style="background:' + washiFor(s.id) + '"></div>'
            + '<div class="card-inner">'
              + '<div>'
                + '<div class="c-head">'
                  + '<div class="c-name">' + (s.pinned ? '<span>📌</span>' : '') + (s.starred ? '<span>★</span>' : '') + '<span class="nm">' + esc(s.name) + '</span></div>'
                  + '<button type="button" class="ref" data-ref="' + esc(s.id) + '" aria-label="刷新余额"><svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg></button>'
                + '</div>'
                + '<div class="c-sub">' + (s.group ? '<em class="tag" style="font-style:normal">' + esc(s.group) + '</em>' : '') + '<span class="c-host">' + esc(hostTxt) + '</span></div>'
              + '</div>'
              + '<div class="c-bal-row"><span class="c-bal">' + esc(fmtBal(s)) + '</span></div>'
              + (s.note ? '<div class="c-note">' + esc(s.note) + '</div>' : '')
              + '<div class="c-foot">'
                + '<div class="c-links">'
                  + '<button type="button" class="act" data-home="' + esc(s.id) + '">官网</button>'
                  + '<button type="button" class="act" data-cpapi="' + esc(s.id) + '">复制</button>'
                + '</div>'
                + '<button type="button" class="chk-btn' + chkCls + '" data-chk="' + esc(s.id) + '">' + chkLbl + '</button>'
              + '</div>'
            + '</div>'
          + '</article>';
        }).join('')
      : '<div class="empty"><div class="empty-in"><h3>' + (total ? '没有翻到匹配的站点' : '开启你的第一页丝带手账 🎀') + '</h3><p>' + (total ? '试试换个关键词，或者切回「全部」看看。' : '点右上角「+ 记一站」录入中转站，或用批量粘贴一次导入；第一次用可以先看看《说明书》。') + '</p>'
        + (!total ? '<div class="empty-acts"><button type="button" class="nav-pill primary" id="em-guide">查看说明书</button><button type="button" class="nav-pill" id="em-paste">批量粘贴导入</button></div>' : '')
        + '</div></div>';

    if ($('em-guide')) $('em-guide').onclick = openGuide;
    if ($('em-paste')) $('em-paste').onclick = openBatchPaste;

    listEl.querySelectorAll('.card').forEach(card => {
      const id = card.dataset.id; let holdT = 0, held = false;
      card.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; held = false; clearTimeout(holdT); holdT = setTimeout(() => { held = true; batchMode = true; picked.add(id); render(); }, 460); });
      const cancel = () => { clearTimeout(holdT); holdT = 0; };
      card.addEventListener('pointermove', cancel); card.addEventListener('pointercancel', cancel);
      card.addEventListener('pointerup', e => { cancel(); if (held || e.target.closest('button')) return; if (batchMode) { if (picked.has(id)) picked.delete(id); else picked.add(id); render(); } else openDetail(id); });
    });
    listEl.querySelectorAll('[data-ref]').forEach(b => b.onclick = async e => { e.stopPropagation(); const s = sites.find(x => x.id === b.dataset.ref); if (!s) return; b.classList.add('spin'); await refreshCardBalance(s, false); b.classList.remove('spin'); });
    listEl.querySelectorAll('[data-home]').forEach(b => b.onclick = e => { e.stopPropagation(); const s = sites.find(x => x.id === b.dataset.home); if (!s) return; const u = getOrigin(s.url || s.apiBase) || s.url; if (!u) return toast('未填写站点网址'); window.open(u, '_blank', 'noopener'); });
    listEl.querySelectorAll('[data-cpapi]').forEach(b => b.onclick = e => { e.stopPropagation(); const s = sites.find(x => x.id === b.dataset.cpapi); if (s) void copyText(getApiBase(s), 'API 地址'); });
    listEl.querySelectorAll('[data-chk]').forEach(b => b.onclick = async e => { e.stopPropagation(); const s = sites.find(x => x.id === b.dataset.chk); if (!s) return; await doCheckin(s, false); render(); });
  }

  function render() {
    mountShell();
    const sites = store.sites, total = sites.length;
    const checkable = sites.filter(s => s.checkinType !== 'none');
    const checked = checkable.filter(isDoneToday);
    const todoCount = checkable.length - checked.length;

    const maxDots = 6;
    const shownStamps = checkable.slice(0, maxDots).map(s => {
      const done = isDoneToday(s);
      const motion = done && stampedIds.has(s.id) ? ' style="animation:none"' : '';
      return '<span' + motion + ' class="stamp-dot' + (done ? ' done' : '') + '" title="' + esc(s.name) + (done ? ' · 已盖章' : ' · 待打卡') + '">' + (done ? '♥' : '♡') + '</span>';
    }).join('') + (checkable.length > maxDots ? '<span class="stamp-count">+' + (checkable.length - maxDots) + '</span>' : '');

    stampedIds = new Set(checked.map(s => s.id));
    $('rk-stamps').innerHTML =
      '<div class="stamp-inner">'
        + '<div class="stamp-left">'
          + '<div class="stamp-meta">今日手账印章 · 共 ' + total + ' 站</div>'
          + '<div class="stamp-row">'
            + (checkable.length ? shownStamps : '<span class="stamp-dot">♡</span>')
            + '<span class="stamp-count">' + checked.length + '/' + checkable.length + '</span>'
          + '</div>'
        + '</div>'
        + '<button type="button" class="stamp-cta' + (checkable.length && todoCount === 0 ? ' all-done' : '') + '" id="fab-chk">'
          + (checkable.length && todoCount === 0 ? '今日全勤 ♥' : '一键盖章' + (todoCount ? ' (' + todoCount + ')' : ''))
        + '</button>'
      + '</div>';
    $('fab-chk').onclick = runBatchCheckin;

    const statusTabs = [['all', '全部'], ['todo', '待打卡'], ['done', '已打卡'], ['none', '无签到']];
    $('rk-tabs').innerHTML = statusTabs.map(([k, n]) => '<button type="button" class="tab-btn' + (filter === k ? ' active' : '') + '" data-tab="' + esc(k) + '">' + esc(n) + '</button>').join('');
    $('rk-tabs').querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { filter = b.dataset.tab; render(); });

    const grpRail = $('rk-grps');
    grpRail.innerHTML = store.groups.map(g => {
      const key = 'g:' + g;
      const cnt = sites.filter(s => s.group === g).length;
      return '<button type="button" class="gpill' + (filter === key ? ' active' : '') + '" data-tab="' + esc(key) + '">' + esc(g) + ' · ' + cnt + '</button>';
    }).join('') + '<button type="button" class="gpill" id="btn-grp">+ 分组</button>';
    grpRail.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { filter = filter === b.dataset.tab ? 'all' : b.dataset.tab; render(); });
    $('btn-grp').onclick = openGroupManager;

    const visible = batchMode ? getVisibleSites() : [];
    if (batchMode) {
      const ids = new Set(visible.map(s => s.id));
      for (const id of picked) if (!ids.has(id)) picked.delete(id);
    }
    renderListOnly();

    const batchSlot = $('rk-batch');
    if (batchMode) {
      batchSlot.innerHTML = '<div class="batch-bar"><span style="font-size:12px">已选 ' + picked.size + ' 项</span><div style="display:flex;gap:6px"><button type="button" id="b-all">全选</button><button type="button" id="b-ref">查余额</button><button type="button" id="b-del" class="danger">删除</button><button type="button" id="b-done">完成</button></div></div>';
      $('b-all').onclick = () => { if (visible.every(s => picked.has(s.id))) picked.clear(); else visible.forEach(s => picked.add(s.id)); render(); };
      $('b-ref').onclick = async () => { const list = sites.filter(s => picked.has(s.id)); if (!list.length) return toast('请先选择站点'); let ok = 0; for (const s of list) { if (await queryBalance(s, true)) ok++; } render(); toast('已刷新 ' + ok + '/' + list.length + ' 个站点余额'); };
      $('b-del').onclick = () => { if (!picked.size) return; if (!confirm('确定批量删除选中的 ' + picked.size + ' 个站点吗？')) return; store.sites = store.sites.filter(s => !picked.has(s.id)); picked.clear(); batchMode = false; saveStore(); render(); toast('批量删除完成'); };
      $('b-done').onclick = () => { batchMode = false; picked.clear(); render(); };
    } else {
      batchSlot.innerHTML = '';
    }
  }

  let autoRefreshBusy = false;
  async function autoRefreshBalances(force = false) {
    if (autoRefreshBusy) return;
    const now = Date.now();
    const staleMs = 3 * 60 * 1000;
    const targets = store.sites.filter(s =>
      (s.apiKey || s.accessToken || s.cookie)
      && (force || !s.balanceUpdatedAt || (now - Number(s.balanceUpdatedAt)) >= staleMs)
    );
    if (!targets.length) return;
    autoRefreshBusy = true;
    try {
      let idx = 0;
      const workers = Array.from({ length: Math.min(3, targets.length) }, async () => {
        while (idx < targets.length) {
          const site = targets[idx++];
          try {
            await refreshCardBalance(site, true);
          } catch {}
        }
      });
      await Promise.all(workers);
    } finally {
      autoRefreshBusy = false;
    }
  }

  document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false });
  document.addEventListener('gesturechange', e => e.preventDefault(), { passive: false });
  let renderedDay = todayKey(), dayTimer;
  function syncDay() {
    clearTimeout(dayTimer);
    const day = todayKey();
    if (day !== renderedDay) { renderedDay = day; render(); }
    const next = new Date();
    next.setHours(24, 0, 0, 100);
    dayTimer = setTimeout(syncDay, Math.max(100, next.getTime() - Date.now()));
  }
  syncDay();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { syncDay(); void autoRefreshBalances(false); }
  });
  window.addEventListener('pageshow', () => { syncDay(); void autoRefreshBalances(false); });

  render();
  setTimeout(() => void autoRefreshBalances(false), 500);
})();