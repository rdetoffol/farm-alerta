import { fetchPrices } from './priceScraperService.js';

const K = 'farmaalerta.pm.v1', $ = id => document.getElementById(id);
const brl = n => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COLORS = ['#0F6B6F', '#E07A1F', '#6A4FD1', '#0E9F6E', '#C2410C', '#2563EB'];
let S = { meds: [], cfg: { margin: 5, freq: 12, push: false, mode: 'direct', endpoint: '' }, last: 0 };
let filter = 'all';

const save = () => { try { localStorage.setItem(K, JSON.stringify(S)); } catch { toast('Sem espaço para salvar os dados.'); } };
async function load() {
  try { const r = localStorage.getItem(K); if (r) S = { ...S, ...JSON.parse(r) }; } catch {}
}
function toast(m) { const t = $('toast'); t.textContent = m; t.style.display = 'block'; setTimeout(() => t.style.display = 'none', 3200); }

// ---- Cálculo de média e alerta ----
export function calc(m) {
  const valid = m.history.filter(h => h.price > 0);
  if (!valid.length) return null;
  const latest = {};
  valid.forEach(h => { if (!latest[h.store] || h.t > latest[h.store].t) latest[h.store] = h; });
  const rows = Object.values(latest).sort((a, b) => a.price - b.price);
  const cur = rows[0].price, avg = valid.reduce((s, h) => s + h.price, 0) / valid.length;
  const pct = (avg - cur) / avg * 100;
  return { rows, cur, avg, pct, save: avg - cur, best: rows[0],
    opp: pct >= S.cfg.margin, hit: m.target != null && cur <= m.target };
}
const active = () => S.meds.map(m => ({ m, c: calc(m) })).filter(x => x.c);

function render() {
  const all = active(), opps = all.filter(x => x.c.opp && !x.m.paused);
  $('sum').innerHTML = `<div><b>${S.meds.length}</b><span>Monitorados</span></div><div class="hot"><b>${opps.length}</b><span>Oportunidades</span></div><div><b>${brl(opps.reduce((s, x) => s + x.c.save, 0))}</b><span>Economia potencial</span></div>`;
  const F = [['all', 'Todos'], ['opp', 'Abaixo da média'], ['hit', 'Preço-alvo atingido']];
  $('filters').innerHTML = F.map(([k, l]) => `<button class="chip ${filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('');
  const list = S.meds.map(m => ({ m, c: calc(m) })).filter(x => filter === 'all' || (x.c && (filter === 'opp' ? x.c.opp : x.c.hit)));
  $('list').innerHTML = list.length ? list.map(({ m, c }) => `<div class="card ${c?.opp ? 'opp' : ''} ${m.paused ? 'paused' : ''}" data-id="${m.id}">
    <div class="row"><div><div class="name">${esc(m.name)}</div><div class="sub">${esc(m.dose || m.active || '')}${m.paused ? ' · pausado' : ''}</div></div>
    ${c?.opp ? '<span class="tag">Oportunidade</span>' : c?.hit ? '<span class="tag t">Preço-alvo</span>' : ''}</div>
    ${c ? `<div class="row"><div><div class="price">${brl(c.cur)}</div><div class="sub">${esc(c.best.store)}</div></div>
    <div class="avg">Média ${brl(c.avg)}<br><span class="${c.pct > 0 ? 'down' : 'up'}">${c.pct > 0 ? '▼' : '▲'} ${Math.abs(c.pct).toFixed(0)}% ${c.pct > 0 ? 'abaixo' : 'acima'} da média</span>${c.pct > 0 ? `<br><span class="down">Economize ${brl(c.save)}</span>` : ''}</div></div>` : '<div class="sub">Sem coletas ainda. Toque para atualizar.</div>'}</div>`).join('')
    : '<div class="empty">Nenhum medicamento ainda. Toque em "Adicionar medicamento" para começar a monitorar a Pague Menos.</div>';
}

// ---- Gráfico SVG (sem dependências) ----
function chart(m) {
  const pts = m.history.filter(h => h.price > 0); if (pts.length < 2) return '';
  const W = 340, H = 160, p = 28, ts = pts.map(h => h.t), ps = pts.map(h => h.price);
  const t0 = Math.min(...ts), t1 = Math.max(...ts), lo = Math.min(...ps) * .97, hi = Math.max(...ps) * 1.03;
  const x = t => p + (t - t0) / (t1 - t0 || 1) * (W - p - 6), y = v => H - 18 - (v - lo) / (hi - lo || 1) * (H - 30);
  const stores = [...new Set(pts.map(h => h.store))], c = calc(m);
  const lines = stores.map((s, i) => `<polyline fill="none" stroke="${COLORS[i % 6]}" stroke-width="2" points="${pts.filter(h => h.store === s).sort((a, b) => a.t - b.t).map(h => `${x(h.t).toFixed(1)},${y(h.price).toFixed(1)}`).join(' ')}"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Evolução dos preços"><line x1="${p}" x2="${W - 6}" y1="${y(c.avg)}" y2="${y(c.avg)}" stroke="#8AA" stroke-dasharray="4 4"/><text x="${p}" y="${y(c.avg) - 4}" font-size="10" fill="#5D7173">média ${brl(c.avg)}</text>${lines}<text x="2" y="${y(hi)+10}" font-size="10" fill="#5D7173">${hi.toFixed(0)}</text><text x="2" y="${y(lo)}" font-size="10" fill="#5D7173">${lo.toFixed(0)}</text></svg><div class="leg">${stores.map((s, i) => `<span><i style="background:${COLORS[i % 6]}"></i>${esc(s)}</span>`).join('')}</div>`;
}

// ---- Telas (sheet) ----
const open = h => { $('pane').innerHTML = h; $('sheet').classList.add('on'); };
const close = () => $('sheet').classList.remove('on');

function detail(id) {
  const m = S.meds.find(x => x.id === id), c = calc(m);
  open(`<div class="row"><div><div class="name">${esc(m.name)}</div><div class="sub">${esc([m.active, m.dose, m.ean].filter(Boolean).join(' · '))}</div></div><button class="chip" id="x">Fechar</button></div>
  ${c ? `<div class="price">${brl(c.cur)} <span class="${c.pct > 0 ? 'down' : 'up'}" style="font-size:15px">${c.pct > 0 ? '▼' : '▲'} ${Math.abs(c.pct).toFixed(0)}% vs média</span></div>${m.target != null ? `<div class="sub">Preço-alvo: ${brl(m.target)}</div>` : ''}${chart(m)}
  <table><tr><th>Loja</th><th>Preço</th><th></th></tr>${c.rows.map(r => `<tr><td>${esc(r.store)}</td><td>${brl(r.price)}</td><td><a href="${esc(r.url)}" target="_blank" rel="noopener">Ir para a loja</a></td></tr>`).join('')}</table>` : '<div class="empty">Sem coletas ainda.</div>'}
  <button class="btn p" id="ref">Forçar atualização agora</button>
  <div class="btns"><button class="btn" id="ed">Editar</button><button class="btn" id="ps">${m.paused ? 'Retomar' : 'Pausar'}</button><button class="btn d" id="del">Excluir</button></div>`);
  $('x').onclick = close;
  $('ref').onclick = async () => { $('ref').textContent = 'Atualizando…'; await refresh([m]); detail(id); };
  $('ed').onclick = () => form(m);
  $('ps').onclick = () => { m.paused = !m.paused; save(); render(); detail(id); };
  $('del').onclick = () => { if (confirm(`Excluir "${m.name}" e todo o histórico?`)) { S.meds = S.meds.filter(x => x !== m); save(); render(); close(); } };
}

function form(m) {
  const n = !m; m = m || {};
  open(`<div class="name">${n ? 'Novo medicamento' : 'Editar medicamento'}</div>
  <label>Nome comercial<input id="fn" value="${esc(m.name)}" required></label>
  <label>Princípio ativo (opcional)<input id="fa" value="${esc(m.active)}"></label>
  <label>Dosagem / apresentação<input id="fd" placeholder="500mg - 30 comprimidos" value="${esc(m.dose)}"></label>
  <label>Código EAN (opcional)<input id="fe" inputmode="numeric" value="${esc(m.ean)}"></label>
  <label>Preço-alvo em R$ (opcional)<input id="ft" inputmode="decimal" value="${m.target ?? ''}"></label>
  <div class="btns"><button class="btn" id="x">Cancelar</button><button class="btn p" id="ok">Salvar</button></div>`);
  $('x').onclick = close;
  $('ok').onclick = async () => {
    const name = $('fn').value.trim(); if (!name) return toast('Informe o nome do medicamento.');
    const t = parseFloat($('ft').value.replace(',', '.'));
    Object.assign(m, { name, active: $('fa').value.trim(), dose: $('fd').value.trim(), ean: $('fe').value.trim(), target: isNaN(t) ? null : t });
    if (n) { m.id = crypto.randomUUID(); m.paused = false; m.history = []; S.meds.push(m); }
    save(); render(); close(); if (n) await refresh([m]);
  };
}

function settings() {
  const c = S.cfg;
  open(`<div class="name">Configurações</div>
  <label>Verificar a cada<select id="cf">${[6, 12, 24].map(h => `<option value="${h}" ${c.freq === h ? 'selected' : ''}>${h} horas</option>`).join('')}</select></label>
  <label>Margem mínima abaixo da média (%)<input id="cm" type="number" min="0" max="50" value="${c.margin}"></label>
  <label class="tgl">Notificações no aparelho<input id="cp" type="checkbox" ${c.push ? 'checked' : ''}></label>
  <label>Fonte dos preços<select id="cs"><option value="direct" ${c.mode !== 'sim' ? 'selected' : ''}>Pague Menos (real)</option><option value="sim" ${c.mode === 'sim' ? 'selected' : ''}>Simulação (demonstração)</option></select></label>
  <label>URL do Worker (só se o acesso direto for bloqueado)<input id="ce" type="url" placeholder="https://seu-worker.workers.dev/prices" value="${esc(c.endpoint)}"></label>
  <div class="btns"><button class="btn" id="ex">Exportar JSON</button><button class="btn" id="im">Importar JSON</button></div>
  <input type="file" id="fi" accept="application/json" hidden>
  <div class="btns"><button class="btn" id="x">Fechar</button><button class="btn p" id="ok">Salvar</button></div>`);
  $('x').onclick = close;
  $('ok').onclick = async () => {
    Object.assign(c, { freq: +$('cf').value, margin: Math.max(0, +$('cm').value || 0), push: $('cp').checked, mode: $('cs').value, endpoint: $('ce').value.trim() });
    if (c.push && 'Notification' in window && Notification.permission !== 'granted') c.push = (await Notification.requestPermission()) === 'granted';
    save(); render(); close(); toast('Configurações salvas.');
  };
  $('ex').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' })); a.download = 'farmaalerta-backup.json'; a.click(); };
  $('im').onclick = () => $('fi').click();
  $('fi').onchange = async e => { try { const d = JSON.parse(await e.target.files[0].text()); if (!Array.isArray(d.meds)) throw 0; S = { ...S, ...d }; save(); render(); close(); toast('Backup importado.'); } catch { toast('Arquivo inválido. Use um backup do FarmaAlerta.'); } };
}

// ---- Coleta e notificações ----
async function refresh(meds) {
  let fails = 0, none = 0, err = '';
  for (const m of meds) {
    try { const rs = await fetchPrices(m, S.cfg); if (!rs.length) none++; rs.forEach(r => m.history.push({ ...r, t: Date.now() })); } catch (e) { fails++; err = e.message; }
  }
  S.last = Date.now(); save(); render();
  if (fails) toast(err || `${fails} medicamento(s) não atualizaram.`); else if (none) toast(`A Pague Menos não retornou resultado para ${none} medicamento(s). Confira nome e dosagem.`);
  const hot = active().filter(x => meds.includes(x.m) && !x.m.paused && (x.c.opp || x.c.hit));
  if (hot.length) notify(hot);
}
async function notify(hot) {
  const msg = hot.map(x => `${x.m.name}: ${brl(x.c.cur)} (${x.c.pct.toFixed(0)}% abaixo da média)`).join('\n');
  toast(`Oportunidade: ${hot[0].m.name} em ${brl(hot[0].c.cur)}`);
  if (S.cfg.push && Notification.permission === 'granted') {
    const reg = await navigator.serviceWorker?.ready; reg ? reg.showNotification('FarmaAlerta: preço abaixo da média', { body: msg, icon: 'icon.svg' }) : new Notification('FarmaAlerta', { body: msg });
  }
}

// ---- Eventos e PWA ----
$('filters').onclick = e => { if (e.target.dataset.f) { filter = e.target.dataset.f; render(); } };
$('list').onclick = e => { const c = e.target.closest('.card'); if (c) detail(c.dataset.id); };
$('add').onclick = () => form(); $('cfg').onclick = settings;
$('sheet').onclick = e => { if (e.target.id === 'sheet') close(); };
let dp; window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); dp = e; $('inst').style.display = 'flex'; });
$('instBtn').onclick = async () => { dp?.prompt(); await dp?.userChoice; $('inst').style.display = 'none'; };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

await load(); render();
if (Date.now() - S.last > S.cfg.freq * 36e5 && S.meds.length) refresh(S.meds.filter(m => !m.paused));
