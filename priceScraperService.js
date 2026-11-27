/**
 * Coleta de preços — somente Pague Menos (loja VTEX, API pública de catálogo).
 * Contrato: fetchPrices(med, cfg) => Promise<[{store, price, url}]>
 * Modos: 'direct' (padrão; consulta o site direto do navegador) e 'sim' (demonstração).
 * Se o navegador bloquear o acesso direto (CORS) e cfg.endpoint estiver preenchido,
 * usa o Worker (pasta worker/) como alternativa.
 */
const BASE = 'https://www.paguemenos.com.br', STORE = 'Pague Menos';
export const STORES = [STORE];
const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const compact = s => norm(s).replace(/(\d)\s+(mg|mcg|g|ml|ui)\b/g, '$1$2');

async function vtex(qs) {
  const r = await fetch(`${BASE}/api/catalog_system/pub/products/search?${qs}&_from=0&_to=19`, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error('Pague Menos respondeu HTTP ' + r.status);
  return r.json();
}

// Menor preço disponível entre os produtos que batem com o cadastro
function cheapest(products, med, strict) {
  const dose = med.dose || '';
  const st = dose.match(/(\d+(?:[.,]\d+)?)\s*(mg|mcg|g|ml|ui)\b/i), qt = dose.match(/(\d+)\s*(?:comprimid|c[aá]psul|capsul|dose|unid|ampola|sach)/i);
  const strength = st ? `${st[1]}${st[2]}`.toLowerCase().replace(',', '.') : '';
  const tokens = compact(med.name).split(/\s+/).filter(t => t.length > 2);
  let best = null;
  for (const p of products) {
    const t = compact(p.productName);
    if (strict) {
      if (!tokens.every(x => t.includes(x))) continue;
      if (strength && !t.includes(strength)) continue;
      if (!med.name.includes('+') && t.includes('+')) continue;                       // evita combinações
      const q = t.match(/(\d+)\s*(?:comprimid|capsul|dose|unid|ampola|sach)/);        // quantidade da embalagem
      if (qt && q && q[1] !== qt[1]) continue;
    }
    for (const it of p.items || []) for (const s of it.sellers || []) {
      const o = s.commertialOffer;
      if (o && o.AvailableQuantity > 0 && o.Price > 0 && (!best || o.Price < best.price)) best = { store: STORE, price: o.Price, url: p.link };
    }
  }
  return best;
}

async function direct(med) {
  if (med.ean) { const hit = cheapest(await vtex(`fq=alternateIds_Ean:${encodeURIComponent(med.ean)}`), med, false); if (hit) return hit; }
  const st = (med.dose || '').match(/(\d+(?:[.,]\d+)?)\s*(mg|mcg|g|ml|ui)\b/i);
  const term = [med.name, st && !compact(med.name).includes(`${st[1]}${st[2]}`.toLowerCase()) ? `${st[1]} ${st[2]}` : ''].join(' ').trim();
  return cheapest(await vtex(`ft=${encodeURIComponent(term)}`), med, true);
}

async function viaWorker(med, endpoint) {
  const q = new URLSearchParams({ name: med.name, ean: med.ean || '', dose: med.dose || '', stores: STORE });
  const r = await fetch(`${endpoint}?${q}`);
  if (!r.ok) throw new Error('Worker respondeu HTTP ' + r.status);
  return (await r.json()).filter(x => x.price > 0);
}

export async function fetchPrices(med, cfg) {
  if (cfg.mode === 'sim') {
    const base = med.base || 30, price = +(base * (0.85 + Math.random() * 0.25)).toFixed(2);
    return [{ store: STORE, price, url: BASE + '/' + encodeURIComponent(med.name) }];
  }
  try { const hit = await direct(med); return hit ? [hit] : []; }
  catch (e) {
    if (cfg.endpoint) return viaWorker(med, cfg.endpoint);
    throw new Error(e instanceof TypeError ? 'O navegador bloqueou o acesso direto à Pague Menos (CORS). Use o Worker: veja LEIAME.md.' : e.message);
  }
}
