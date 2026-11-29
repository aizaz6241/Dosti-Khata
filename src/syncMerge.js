// Phone ke purane data mein server ki "sirf jo badla" wali tabdeeliyan jodna (React ke bina: test bhi ho sake)
export const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const atMs = (x) => new Date(x?.at || 0).getTime();
// Phone ke purane data mein server ki tabdeeliyan jodo. Wapas: naya data + kuch badla ya nahi.
export function mergeEntries(prev, d) {
  const prevRows = prev.rows || [], prevAct = prev.activity || [];
  if (d.full) {
    const rows = d.rows || [], activity = d.activity || [];
    return { rows, activity, changed: !sameJson(rows, prevRows) || !sameJson(activity, prevAct) };
  }
  const keep = d.khatas ? new Set(d.khatas.map((k) => k.id)) : null; // khatas na aayein = list nahi badli
  const fresh = new Set(d.fresh || []); // yeh khate poore aaye: purana hata do
  const gone = new Set((d.gone || []).map(String));
  const incoming = new Map((d.rows || []).map((r) => [String(r._id), r]));
  const kOk = (x) => (!keep || keep.has(x.khataId || 'k_legacy')) && !fresh.has(x.khataId || 'k_legacy');
  const rows = prevRows.filter((r) => kOk(r) && !gone.has(String(r._id)) && !(r.clientId && gone.has(r.clientId)) && !incoming.has(String(r._id)));
  rows.push(...incoming.values());
  const seen = new Set();
  const activity = [...(d.activity || []), ...prevAct.filter(kOk)]
    .filter((a) => { const id = String(a._id); if (seen.has(id)) return false; seen.add(id); return true; })
    .sort((a, b) => atMs(b) - atMs(a)).slice(0, 600);
  const changed = rows.length !== prevRows.length || incoming.size > 0 || !sameJson(activity.slice(0, 5), prevAct.slice(0, 5)) || activity.length !== prevAct.length;
  return { rows, activity, changed };
}
const MINE_COLS = ['accounts', 'ptx', 'contacts', 'links'];
export function mergeMine(prev, d) {
  if (d.full) {
    const out = { ...Object.fromEntries(MINE_COLS.map((c) => [c, d[c] || []])), prefs: d.prefs };
    return { mine: out, changed: !sameJson(out, prev) };
  }
  const out = { prefs: d.prefs };
  let changed = !sameJson(d.prefs, prev?.prefs);
  for (const c of MINE_COLS) {
    const gone = new Set((d.gone?.[c] || []).map(String));
    const inc = new Map((d[c] || []).map((r) => [String(r._id), r]));
    const old = prev?.[c] || [];
    const list = old.filter((r) => !gone.has(String(r._id)) && !inc.has(String(r._id)));
    list.push(...inc.values());
    if (inc.size || list.length !== old.length) changed = true;
    out[c] = list;
  }
  return { mine: out, changed };
}
