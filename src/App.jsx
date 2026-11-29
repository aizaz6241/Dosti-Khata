import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Home as HomeIcon, BookOpen, BarChart3, Plus, Receipt, ArrowUpRight, LogOut, KeyRound, Smartphone, HandCoins, Bell, BellOff, RefreshCw, History, Mic, ArrowDownLeft, ArrowLeftRight, CalendarDays, Landmark, Users, Undo2, Grip, ListOrdered, FileDown, Target, Coins, UserRound, ShieldCheck, Link2, Download, AtSign, Pencil, Lock as LockIcon, LockOpen, CloudUpload, BadgeCheck, ChevronLeft, ChevronRight, UserPlus, Sparkles } from 'lucide-react';
import { api, LS, thisMonth, haptic, nowTime, today } from './lib';
import { computeLedger, monthStats } from '../server/ledger.js';
import { useKhata, applyQueue, applyMine, newId } from './sync';
import { accountBalances, peopleLedger, netWorth, monthReport, toPKR, idOf, sharedSpend, khataFlows, effectiveRates, flowOf, rangeReport } from '../server/money.js';
import { MeraHome, MeraAccounts, MeraAnalytics, MeraPeople, MeraTxns, AccountDetail, ContactDetail } from './mine/MeraScreen';
import RangePicker from './mine/RangePicker';
import { periodOf, periodLabel, shiftPeriod } from './mine/period';
import AccountLink from './mine/AccountLink';
import ModeSwitch from './components/ModeSwitch';
import { TxnForm, AccountForm, ContactForm, RatesForm } from './mine/forms';
import { setCustomCats } from './mine/meta';
import BudgetForm from './mine/BudgetForm';
import BudgetPage from './mine/BudgetPage';
import { buildCoach } from './mine/coach';
import { STARTERS } from './mine/institutions';
import BackupSheet, { buildBackup, saveBackup, backupCfg, isIOS, BK } from './mine/Backup';
import PayoutSheet from './mine/Payout';
import { usePush } from './push';
import { getTheme, setTheme, isDark, getLang, setLang } from './theme';
import { chime } from './chime';
import Sheet from './components/Sheet';
import EntryDetail from './components/EntryDetail';
import { ExpenseForm, PaymentForm, PinForm } from './components/Forms';
import { Home, Khata, Mahina, InstallGuide } from './screens';
import Welcome from './components/Welcome';
import KhataList, { colorOf } from './components/KhataList';
import { AddFriendMenu, MyQr, QrScan, LinkAccept, codeFrom } from './components/AddFriend';
import { GroupView, GroupExpenseForm, GroupPaymentForm, GroupEntryDetail, NewGroupForm, GroupInfo, GroupJoin, groupNumbers } from './components/Group';
import { GoogleButton } from './google';
import { AppLockScreen, AppLockForm, hasAppLock, clearAppLock } from './applock';
import ActivityView, { relevant } from './components/Activity';
import SyncDot from './components/SyncDot';
import VoiceEntry from './components/VoiceEntry';
import BatchReview, { itemOk } from './components/BatchReview';

const COLORS = { aizaz: '#3D52D5', abdullah: '#D4931A' };
const DEFAULT_PEOPLE = [{ id: 'aizaz', name: 'Aizaz' }, { id: 'abdullah', name: 'Abdullah' }];

export default function App() {
  const [token, setToken] = useState(LS.get('khata.token'));
  const [me, setMe] = useState(LS.get('khata.me'));
  const [people, setPeople] = useState(LS.get('khata.people', DEFAULT_PEOPLE));
  const [profile, setProfile] = useState(LS.get('khata.profile')); // naam, @username, Google juda ya nahi
  const member = profile ? !!profile.member : DEFAULT_PEOPLE.some((p) => p.id === me); // Aizaz-Abdullah wala khata
  const [locked, setLocked] = useState(() => !!LS.get('khata.token') && hasAppLock());
  const [lockOn, setLockOn] = useState(hasAppLock);
  const [month, setMonth] = useState(thisMonth());
  const [khataMonth, setKhataMonth] = useState(thisMonth());
  const [mode, setModeRaw] = useState(LS.get('khata.mode', 'dosti')); // 'dosti' (saanjha khata) ya 'mera' (apna paisa)
  const [tabs2, setTabs2] = useState({ dosti: 'home', mera: 'home' });
  const tab = tabs2[mode];
  const setTab = (id) => setTabs2((t) => ({ ...t, [mode]: id }));
  const setMode = (m) => { if (m === mode) return; haptic(10); setModeRaw(m); LS.set('khata.mode', m); window.scrollTo({ top: 0 }); };
  const [live, setLive] = useState(LS.get('khata.rates', null)); // live currency rate
  const [theme, setThemeS] = useState(getTheme);
  const [, setDarkTick] = useState(0);
  useEffect(() => { const f = () => setDarkTick((n) => n + 1); window.addEventListener('khata-theme', f); return () => window.removeEventListener('khata-theme', f); }, []);
  useEffect(() => { // rang: Mera neela, Dosti hara (andhere mein gehra)
    document.body.dataset.mode = token ? mode : 'dosti';
    const dark = isDark();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? (token && mode === 'mera' ? '#0D1018' : '#0E1412') : token && mode === 'mera' ? '#1E2878' : '#0F3D33');
  });
  const [sheet, setSheet] = useState(null);
  // Android ka "back" button: pehle sheet band ho, app band na ho
  const sheetOpen = !!sheet;
  const pushed = useRef(false); // humne history mein ek qadam joda hai?
  useEffect(() => {
    if (sheetOpen && !pushed.current) { pushed.current = true; history.pushState({ sheet: true }, ''); }
    else if (!sheetOpen && pushed.current) { pushed.current = false; history.back(); }
  }, [sheetOpen]);
  useEffect(() => {
    const pop = () => { if (pushed.current) { pushed.current = false; setSheet(null); } };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  const [batch, setBatch] = useState(null); // AI ki kai entries, save se pehle
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [loginErr, setLoginErr] = useState('');
  const [installEvt, setInstallEvt] = useState(null);
  const [installHidden, setInstallHidden] = useState(LS.get('khata.installHidden', false));
  const toastT = useRef();

  const myColor = COLORS[me] || colorOf(me);

  const say = (t) => { setToast(t); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(''), 2600); };

  const pushRef = useRef(null);
  const logout = useCallback(() => {
    pushRef.current?.disable?.().catch?.(() => {});
    ['khata.token', 'khata.rows', 'khata.me', 'khata.activity', 'khata.seenAct', 'khata.mine', 'khata.lastAcc', 'khata.profile', 'khata.gHide', 'khata.khatas', 'khata.requests', 'khata.active', 'khata.seenK', 'khata.sync', 'khata.coach', 'khata.coachTry'].forEach(LS.del);
    clearAppLock(); setLockOn(false); setLocked(false); setActiveKRaw(null);
    setToken(null); setMe(null); setProfile(null);
  }, []);

  const sync = useKhata({ token: token && me ? token : null, me, onError: (m) => say('Sync nahi hui: ' + m), onUnauthorized: logout, onRemote: () => { chime(); haptic([30, 40, 30]); } });
  const pushState = usePush({ token, me });
  pushRef.current = pushState;

  // ---- Khate: har dost ka alag. activeK = abhi kaun sa khata khula hai ----
  const [activeK, setActiveKRaw] = useState(LS.get('khata.active', null));
  const setActiveK = (id) => { setActiveKRaw(id); if (id) LS.set('khata.active', id); else LS.del('khata.active'); setTabs2((t) => ({ ...t, dosti: 'home' })); window.scrollTo({ top: 0 }); };
  const [seenK, setSeenK] = useState(LS.get('khata.seenK', {})); // har khate mein badlav kab tak dekh liye
  const seenAct = LS.get('khata.seenAct', 0); // purana (sirf ek khata wala) hisaab
  const khataMeta = useMemo(() => {
    if (sync.khatas) return sync.khatas;
    // Pehli dafa (server se list aane se pehle): purana khata
    const o = people.find((p) => p.id !== me);
    return member && o ? [{ id: 'k_legacy', members: DEFAULT_PEOPLE.map((p) => p.id), other: { id: o.id, name: o.name, username: o.id }, nickname: '' }] : [];
  }, [sync.khatas, people, me, member]);
  const idsFor = useCallback((kid) => khataMeta.find((k) => k.id === (kid || 'k_legacy'))?.members || DEFAULT_PEOPLE.map((p) => p.id), [khataMeta]);
  const allRows = useMemo(() => (sync.rows && me ? applyQueue(sync.rows, sync.queue, me, idsFor) : null), [sync.rows, sync.queue, me, idsFor]);
  const khataList = useMemo(() => {
    const list = khataMeta.map((k) => {
      const rows = (allRows || []).filter((r) => (r.khataId || 'k_legacy') === k.id);
      const seen = seenK[k.id] ?? seenAct;
      const acts = (sync.activity || []).filter((a) => (a.khataId || 'k_legacy') === k.id);
      const unread = acts.filter((a) => a.by !== me && new Date(a.at).getTime() > seen).length;
      // WhatsApp ki tarah: jis khate mein sab se taaza kaam hua (nayi entry, badli, mitai) woh upar
      let last = rows.reduce((m, r) => { const t = String(r.updatedAt || r.createdAt || r.date || ''); return t > m ? t : m; }, String(k.createdAt || ''));
      const lastAct = acts.reduce((m, a) => (!m || String(a.at) > String(m.at) ? a : m), null);
      if (lastAct && String(lastAct.at) > last) last = String(lastAct.at);
      if (k.type === 'group') {
        const g = groupNumbers(k, rows, me);
        return { ...k, color: colorOf(k.id), lene: g.lene, dene: g.dene, unread, last, lastAct };
      }
      const balance = computeLedger(rows, k.members).balance;
      const amt = balance.amount > 0 ? balance.amount : 0;
      return { ...k, name: k.nickname || k.other.name, color: colorOf(k.other.id), balance, lene: balance.to === me ? amt : 0, dene: balance.from === me ? amt : 0, unread, last, lastAct };
    });
    return list.sort((a, b) => (b.last > a.last ? 1 : b.last < a.last ? -1 : 0));
  }, [khataMeta, allRows, sync.activity, seenK, me]);
  const activeAny = khataList.find((k) => k.id === activeK) || null;
  const group = activeAny?.type === 'group' ? activeAny : null; // group khula hai
  const active = group ? null : activeAny; // do logon wala khata
  const groupRows = useMemo(() => (group && allRows ? allRows.filter((r) => r.khataId === group.id) : []), [group, allRows]);
  const friends = useMemo(() => khataList.filter((k) => k.type !== 'group').map((k) => ({ id: k.other.id, name: k.name })), [khataList]);
  const otherId = active?.other.id || null;
  const ids = useMemo(() => (active ? active.members : [me, '_koi']), [active, me]);
  const names = useMemo(() => {
    const n = { [me]: DEFAULT_PEOPLE.find((p) => p.id === me)?.name || profile?.name || 'Aap' };
    if (active) n[otherId] = active.name;
    return n;
  }, [me, profile, active, otherId]);
  const colors = useMemo(() => ({ ...COLORS, [me]: myColor, ...(active ? { [otherId]: active.color } : {}) }), [me, myColor, active, otherId]);
  const khataPeople = useMemo(() => ids.map((id) => ({ id, name: names[id] || 'Dost' })), [ids, names]);

  // Hisaab phone par hi banta hai (offline bhi): sirf khule hue khate ka
  const data = useMemo(() => {
    if (!allRows || !me) return null;
    const rows = active ? allRows.filter((r) => (r.khataId || 'k_legacy') === active.id) : [];
    const ledger = computeLedger(rows, ids);
    const months = [...new Set(rows.map((r) => String(r.date).slice(0, 7)))].sort().reverse();
    // Har entry ke saath us ki tabdeeliyon ki history
    const activity = active ? (sync.activity || []).filter((a) => (a.khataId || 'k_legacy') === active.id && relevant(a, me, ids)) : [];
    const hist = {};
    for (const a of [...activity].reverse()) (hist[a.key] ||= []).push(a);
    const entries = ledger.entries.map((e) => {
      const h = hist[e.clientId || e._id] || [];
      return { ...e, history: h, edits: h.filter((a) => a.action === 'update') };
    });
    return { people: khataPeople, me, rows, ...ledger, entries, activity, stats: monthStats(rows, ids, month), homeStats: monthStats(rows, ids, thisMonth()), months };
  }, [allRows, sync.activity, me, ids, khataPeople, month, active]);
  // Din badalne par (raat 12 baje, ya app subah khule) hisaab khud naye din/mahine par
  const [dayKey, setDayKey] = useState(today());
  useEffect(() => {
    const check = () => setDayKey((d) => (d === today() ? d : today()));
    const t = setInterval(check, 60e3);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check); };
  }, []);
  const meraMonth = dayKey.slice(0, 7);
  const prevDay = useRef(dayKey);
  const [aPeriod, setAPeriod] = useState(() => periodOf('month')); // analytics ki muddat
  const [tPeriod, setTPeriod] = useState(() => periodOf('month')); // len-den ki muddat
  useEffect(() => { // purana "is hafte/is mahine" khula tha to naye wale par le jao
    const old = prevDay.current; prevDay.current = dayKey;
    if (old === dayKey) return;
    const roll = (p) => (['week', 'month', 'year'].includes(p.kind) && old >= p.from && old <= p.to ? periodOf(p.kind, dayKey) : p);
    setAPeriod(roll); setTPeriod(roll);
  }, [dayKey]);

  // Mera Hisaab: phone par hi hisaab (offline bhi). Dosti khata bhi is mein gina jata hai.
  const mera = useMemo(() => {
    const mine = applyMine(sync.mine, sync.queue, me);
    setCustomCats(mine.prefs?.customCats);
    const rates = effectiveRates(mine.prefs, live?.rates);
    const rows = allRows || []; // sab doston ke khate
    const friendOf = Object.fromEntries(khataList.map((k) => [k.id, k.name]));
    const kOfRow = new Map(rows.map((r) => [String(r.clientId || r._id), r.khataId || 'k_legacy']));
    const flows = khataFlows(mine.links, rows, me).map((f) => ({ ...f, friend: friendOf[kOfRow.get(String(f.entryId))] })); // khate ki entries jo kisi account se judi hain
    const allTx = [...mine.ptx, ...flows];
    const spend = sharedSpend(rows, me); // khate mein mera hissa = mera kharcha
    const balances = accountBalances(mine.accounts, allTx);
    const people = peopleLedger(mine.contacts.filter((c) => !c.archived), mine.ptx, mine.accounts);
    const worth = netWorth(mine.accounts, balances, rates);
    let owedToMe = 0, iOwe = 0;
    for (const p of Object.values(people)) { // ek bande ke sab currency wale baqi rupay mein mila kar
      let net = 0;
      for (const [cur, v] of Object.entries(p.balance)) net += toPKR(v, cur, rates) ?? 0;
      if (net > 0) owedToMe += net; else iOwe += -net;
    }
    for (const k of khataList) { owedToMe += k.lene; iOwe += k.dene; }
    const linkOf = Object.fromEntries(mine.links.map((l) => [String(l.entryId), l.accountId]));
    const reportFor = (m) => monthReport(mine.ptx, mine.accounts, m, rates, spend);
    const reportRange = (p) => {
      const pw = ['week', 'month', 'year'].includes(p.kind) ? shiftPeriod(p, -1) : null; // pichla asal mahina/hafta/saal
      return rangeReport(mine.ptx, mine.accounts, p.kind === 'all' ? minDate : p.from, p.kind === 'all' ? today() : p.to, rates, spend, pw);
    };
    const minDate = [...allTx, ...spend].reduce((m, t) => (t.date && t.date < m ? t.date : m), today());
    const budget = Number(mine.prefs?.budget) || 0;
    const catBudgets = mine.prefs?.catBudgets || {};
    return { mine, rates, balances, people, worth, owedToMe, iOwe, allTx, spend, linkOf, reportFor, reportRange, minDate, budget, catBudgets, report: reportFor(meraMonth) };
  }, [sync.mine, sync.queue, me, meraMonth, live, allRows, khataList, dayKey]);

  // Money Manager ka hisaab: sirf jab Analytics ya Budget khula ho (phone par, server par kuch nahi)
  const coach = useMemo(() => (mode === 'mera' && ['analytics', 'budget'].includes(tab)
    ? buildCoach({ mine: mera.mine, spend: mera.spend, rates: mera.rates, balances: mera.balances, owedToMe: mera.owedToMe, iOwe: mera.iOwe, t: dayKey })
    : null), [mode, tab, mera, dayKey]);
  // Jin dosti khaton mein aap ne dene hain (khata chukao)
  const dueKhate = khataList.filter((k) => k.type !== 'group' && k.dene > 0.5);

  // Khud backup: waqt ho gaya to Android par file khud save, iPhone par ek tap wala card
  const [backupDue, setBackupDue] = useState(false);
  const autoRan = useRef(false);
  const latest = useRef({}); latest.current = { data, mine: sync.mine, queue: sync.queue, people, allRows };
  const dataReady = !!data && !!sync.rows;
  useEffect(() => {
    if (!token || !me || !dataReady || autoRan.current) return;
    autoRan.current = true;
    const c = backupCfg();
    if (!c.last) { LS.set(BK, { ...c, last: Date.now() }); return; } // pehli dafa: aaj se ginti
    if (!c.every || Date.now() - c.last < c.every * 864e5) return;
    // Thora ruk kar (taake server se taza data aa jaye), phir save. Timer cancel nahi hota.
    setTimeout(async () => {
      const L = latest.current;
      const mineNow = applyMine(L.mine, L.queue, me);
      if ((mineNow.ptx.length + (L.allRows?.length || 0)) === 0) { LS.set(BK, { ...c, last: Date.now() }); return; }
      if (isIOS()) { setBackupDue(true); return; }
      try { await saveBackup(buildBackup({ me, names: Object.fromEntries(L.people.map((p) => [p.id, p.name])), mine: mineNow, rows: L.allRows || [] }), { share: false }); LS.set(BK, { ...c, last: Date.now() }); say('Backup khud phone mein save ho gaya (Downloads)'); }
      catch { setBackupDue(true); }
    }, 5000);
  }, [token, me, dataReady]);

  // PDF wala hissa pehle se load: phir net na ho tab bhi PDF ban jaye
  useEffect(() => {
    if (mode !== 'mera' || !navigator.onLine) return;
    const t = setTimeout(() => { import('./mine/pdf.js').then((m) => m.warm?.()).catch(() => {}); }, 2500);
    return () => clearTimeout(t);
  }, [mode]);

  // Live rate (USDT: Binance P2P) — jab koi doosri currency ka account ho
  const loanCurs = [...new Set(mera.mine.ptx.filter((t) => !t.accountId && t.currency && t.currency !== 'PKR').map((t) => t.currency))];
  const needLive = true; // dollar/USDT rate hamesha taza (qarz ya account mein kabhi bhi lag sakta hai)
  useEffect(() => {
    if (!token || !needLive) return;
    let stop = false;
    const get = () => { if (document.visibilityState !== 'visible' || !navigator.onLine) return; api('/rates').then((r) => { if (!stop && r?.rates) { setLive(r); LS.set('khata.rates', r); } }).catch(() => {}); };
    get();
    const t = setInterval(get, 3 * 60e3);
    const v = () => get();
    document.addEventListener('visibilitychange', v);
    return () => { stop = true; clearInterval(t); document.removeEventListener('visibilitychange', v); };
  }, [token, needLive]);
  // Login token ki muddat khatam hone se pehle khud naya (dobara PIN na dalna pare)
  useEffect(() => {
    if (!token || !navigator.onLine) return;
    const p = token.split('.');
    if (p.length === 3 && Number(p[1]) - Date.now() / 1000 > 60 * 86400) return;
    api('/token', { method: 'POST' }).then((r) => { if (r?.token && r.token !== token) { LS.set('khata.token', r.token); setToken(r.token); } }).catch(() => {});
  }, [token]);
  useEffect(() => { // apna account (naam, username, Google) server se
    if (!token) return;
    api('/account').then((p) => {
      setProfile(p); LS.set('khata.profile', p);
    }).catch(() => {});
  }, [token]);
  // App lock: app background mein 30 second se zyada rahe to dobara PIN
  useEffect(() => {
    if (!lockOn) return;
    let hiddenAt = 0;
    const v = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 30e3) setLocked(true);
    };
    document.addEventListener('visibilitychange', v);
    return () => document.removeEventListener('visibilitychange', v);
  }, [lockOn]);
  useEffect(() => { // naam server se (agar badle hon)
    api('/people').then((r) => { setPeople(r.people); LS.set('khata.people', r.people); }).catch(() => {});
  }, []);

  // App icon ko daba kar shortcut (Naya kharcha / Paise bheje)
  useEffect(() => {
    const add = new URLSearchParams(location.search).get('add');
    if (member && ['expense', 'payment', 'loan'].includes(add)) { setModeRaw('dosti'); setActiveK(LS.get('khata.active') || 'k_legacy'); setSheet({ kind: add }); history.replaceState(null, '', '/'); }
  }, []);

  useEffect(() => {
    const h = (e) => { e.preventDefault(); setInstallEvt(e); };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);
  const standalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone);

  // Android/Chrome: seedha install. iPhone: Apple seedha install nahi karne deta, is liye tareeqa dikhao
  const install = async () => {
    if (installEvt) {
      installEvt.prompt();
      const r = await installEvt.userChoice.catch(() => null);
      setInstallEvt(null);
      setSheet(null);
      if (r?.outcome === 'accepted') say('App install ho rahi hai');
    } else setSheet({ kind: 'install' });
  };

  const applyLogin = (r) => {
    const tried = LS.get('khata.pinTry'); // purane account ka PIN kitna lamba tha: agli dafa utna likhte hi khule
    if (tried?.who === r.me) LS.set('khata.pinLen.' + r.me, tried.len);
    LS.del('khata.pinTry');
    LS.set('khata.token', r.token); LS.set('khata.me', r.me); LS.set('khata.people', r.people);
    if (r.profile) { LS.set('khata.profile', r.profile); setProfile(r.profile); }
    setPeople(r.people); setMe(r.me); setToken(r.token);
  };
  const login = async (user, pin, reset) => { // purana account: naam + PIN
    setBusy(true); setLoginErr('');
    try { applyLogin(await api('/login', { method: 'POST', body: { user, pin } })); }
    catch (e) { setLoginErr(e.message); reset(); haptic(60); }
    setBusy(false);
  };
  const [welcomeErr, setWelcomeErr] = useState('');
  const [gHide, setGHide] = useState(() => Date.now() - (LS.get('khata.gHide') || 0) < 3 * 864e5); // "baad mein": 3 din baad phir
  const googleLogin = async (credential) => {
    setBusy(true); setWelcomeErr('');
    try { applyLogin(await api('/auth/google', { method: 'POST', body: { credential } })); }
    catch (e) { setWelcomeErr(e.message); }
    setBusy(false);
  };
  const guestLogin = async () => {
    setBusy(true); setWelcomeErr('');
    try { applyLogin(await api('/auth/guest', { method: 'POST' })); }
    catch (e) { setWelcomeErr(e.message); }
    setBusy(false);
  };
  // Is account se Google jodo. Google pehle se kisi aur account ka ho to poocho.
  const linkGoogle = async (credential) => {
    setBusy(true);
    try {
      const p = await api('/account/google', { method: 'POST', body: { credential } });
      setProfile(p); LS.set('khata.profile', p);
      setSheet(null); say('Google jud gaya. Ab data mehfooz hai.');
    } catch (e) {
      if (e.status === 409 && e.data?.conflict) setSheet({ kind: 'gconflict', credential, email: e.data.email });
      else say(e.message);
    }
    setBusy(false);
  };
  // "Purana account kholo": is phone ka abhi wala (naya) account chhor kar Google wala
  const switchToGoogle = async (credential) => {
    if (sync.queue.length) {
      if (!navigator.onLine) { say('Pehle net on karo taake abhi ki entries sync ho jayein.'); return; }
      await sync.flush();
    }
    setBusy(true);
    try {
      const r = await api('/auth/google', { method: 'POST', body: { credential } });
      ['khata.rows', 'khata.activity', 'khata.seenAct', 'khata.mine', 'khata.lastAcc', 'khata.gHide', 'khata.khatas', 'khata.requests', 'khata.active', 'khata.seenK', 'khata.sync', 'khata.coach', 'khata.coachTry'].forEach(LS.del);
      clearAppLock();
      applyLogin(r);
      location.reload();
    } catch (e) { say(e.message); setBusy(false); }
  };
  const saveProfile = async (path, body, msg) => {
    const p = await api(path, { method: 'POST', body });
    setProfile(p); LS.set('khata.profile', p); setSheet(null); say(msg);
  };

  // Save foran phone par, phir server par (net na ho to baad mein khud)
  const keyOf = (e) => e.clientId || e._id;
  // Khate ki entry ko mere account se jodo / alag karo (sirf mere liye)
  const setLink = async (entryKey, accountId) => {
    const old = mera.mine.links.find((l) => String(l.entryId) === String(entryKey));
    const key = old ? idOf(old) : `lnk-${me}-${entryKey}`; // har bande ki apni key (dono jod saken)
    if (accountId) { LS.set('khata.lastAcc', accountId); await sync.enqueue({ col: 'links', kind: 'create', key, body: { entryId: entryKey, accountId } }); }
    else if (mera.linkOf[entryKey]) await sync.enqueue({ col: 'links', kind: 'delete', key });
  };
  const save = async (raw, entry) => {
    const { _link, ...rest } = raw;
    const body = { ...rest, khataId: entry?.khataId || activeK || 'k_legacy' };
    const key = entry ? keyOf(entry) : newId();
    await sync.enqueue(entry ? { kind: 'update', key, body } : { kind: 'create', key, body });
    if (_link !== undefined) await setLink(key, _link);
    haptic(12);
    setSheet(null);
    const msg = entry ? 'Tabdeeli save ho gayi' : { payment: 'Payment save ho gayi', loan: 'Qarz save ho gaya', expense: 'Kharcha save ho gaya' }[body.type];
    say(navigator.onLine ? msg : msg + '. Net aate hi sync hogi');
  };
  // Mera Hisaab: save / delete (pehle phone, phir server)
  const mSave = async (col, body, row) => {
    const key = row ? idOf(row) : newId();
    await sync.enqueue({ col, kind: row ? 'update' : 'create', key, body });
    return key;
  };
  const mRemove = async (col, row) => { await sync.enqueue({ col, kind: 'delete', key: idOf(row) }); };
  const quickAccount = (body) => { const key = newId(); sync.enqueue({ col: 'accounts', kind: 'create', key, body: { ...body, archived: false } }); return key; };
  const quickContact = (body) => { const key = newId(); sync.enqueue({ col: 'contacts', kind: 'create', key, body: { ...body, phone: '', archived: false } }); return key; };
  const doneMsg = (m) => say(navigator.onLine ? m : m + '. Net aate hi sync hoga');

  const confirm = async (entry) => {
    await sync.enqueue({ kind: 'confirm', key: keyOf(entry) });
    haptic(15);
    setSheet(null);
    say('Shukriya. Tasdeeq ho gayi ✓');
  };
  const remove = async (entry) => {
    await sync.enqueue({ kind: 'delete', key: keyOf(entry) });
    if (mera.linkOf[keyOf(entry)]) await setLink(keyOf(entry), '');
    setSheet(null);
    say(navigator.onLine ? 'Entry delete ho gayi' : 'Delete ho gayi. Net aate hi sync hogi');
  };
  const changePin = async (oldPin, newPin) => {
    setBusy(true);
    try {
      const r = await api('/pin', { method: 'POST', body: { oldPin, newPin } });
      LS.set('khata.token', r.token); setToken(r.token); LS.set('khata.pinLen.' + me, newPin.length);
      setSheet(null); say('PIN badal gaya');
    } finally { setBusy(false); }
  };

  const unread = activeAny ? activeAny.unread : 0;
  const unreadAll = khataList.reduce((n, k) => n + k.unread, 0);
  // Khata khola: jo dost ne naya likha / badla (pichli dafa dekhne ke baad) woh is dafa roshan (highlight) dikhe
  const [openSeen, setOpenSeen] = useState({ id: null, at: 0 });
  useEffect(() => { if (activeK) setOpenSeen({ id: activeK, at: seenK[activeK] ?? seenAct }); }, [activeK]); // eslint-disable-line react-hooks/exhaustive-deps
  const newKeys = useMemo(() => {
    if (!activeAny || openSeen.id !== activeAny.id) return new Set();
    return new Set((sync.activity || []).filter((a) => (a.khataId || 'k_legacy') === activeAny.id && a.by !== me && new Date(a.at).getTime() > openSeen.at && a.action !== 'delete').map((a) => String(a.key)));
  }, [sync.activity, activeAny, openSeen, me]);
  useEffect(() => { // Khata dekh liya: thori der baad "parh liya" (ginti khatam, roshni is dafa rehti hai)
    if (mode !== 'dosti' || !activeAny || !unread) return undefined;
    const t = setTimeout(() => { const s = { ...LS.get('khata.seenK', {}), [activeAny.id]: Date.now() }; setSeenK(s); LS.set('khata.seenK', s); }, 1200);
    return () => clearTimeout(t);
  }, [mode, tab, unread, activeAny]);

  // Link / QR / notification se app khuli: ?khata= ?k= ?q= ?requests=
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (['khata', 'k', 'q', 'requests'].some((x) => q.has(x))) { LS.set('khata.deeplink', location.search); history.replaceState(null, '', '/'); }
  }, []);
  useEffect(() => {
    if (!token || !me || !sync.khatas) return;
    const dl = LS.get('khata.deeplink');
    if (!dl) return;
    LS.del('khata.deeplink');
    const q = new URLSearchParams(dl);
    setModeRaw('dosti'); LS.set('khata.mode', 'dosti');
    if (q.get('khata')) setActiveK(q.get('khata'));
    else if (q.get('k')) openCode(q.get('k'));
    else if (q.get('q')) joinQr(q.get('q'));
    else setActiveK(null);
  }, [token, me, sync.khatas]);


  // ---- Dost jodna ----
  const openKhata = async (id) => { await sync.pull(); setModeRaw('dosti'); LS.set('khata.mode', 'dosti'); setActiveK(id); };
  async function joinQr(code) {
    setSheet(null);
    try { const r = await api('/khatas/join', { method: 'POST', body: { code } }); haptic([20, 30, 20]); await openKhata(r.khata.id); say(r.created ? `${r.khata.other.name} ke saath khata shuru ho gaya` : `${r.khata.other.name} ke saath khata pehle se hai`); }
    catch (e) { say(e.message); }
  }
  const acceptLink = async (code, existing) => {
    if (existing) { setSheet(null); return openKhata(existing); }
    const r = await api('/khatas/link/accept', { method: 'POST', body: { code } });
    setSheet(null); haptic(15); await openKhata(r.khata.id); say(`${r.khata.other.name} ke saath khata shuru ho gaya`);
  };
  const requestUser = async (username) => {
    const r = await api('/khatas/request', { method: 'POST', body: { username } });
    if (r.khata) { setSheet(null); await openKhata(r.khata.id); say(r.exists ? 'Is dost ke saath khata pehle se hai' : `${r.khata.other.name} ke saath khata shuru ho gaya`); return; }
    setSheet(null); sync.pull(); say(r.again ? 'Request pehle hi bheji hui hai' : `Request bhej di. @${r.to.username} qabool karega to khata shuru`);
  };
  const shareLink = async () => {
    try {
      const r = await api('/khatas/link', { method: 'POST' });
      const text = `Assalam o Alaikum! Dosti Khata par mere saath hisaab rakho. Yeh link kholo aur "Haan" dabao:\n${r.url}`;
      if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
      window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
    } catch (e) { say(e.message); }
  };
  const reqAct = async (id, act) => {
    setBusy(true);
    try {
      const r = await api(`/khatas/requests/${id}/${act}`, { method: 'POST' });
      if (act === 'accept' && r.khata) { await openKhata(r.khata.id); say(`${r.khata.other.name} ke saath khata shuru ho gaya`); }
      else { await sync.pull(); say(act === 'reject' ? 'Request hata di' : 'Request wapas le li'); }
    } catch (e) { say(e.message); }
    setBusy(false);
  };
  // Koi bhi code (QR / link): kaun sa hai, us hisaab se
  function openCode(c) {
    if (c.startsWith('q.')) return joinQr(c);
    if (c.startsWith('l.')) return setSheet({ kind: 'linkaccept', code: c });
    setSheet({ kind: 'groupjoin', code: c, info: null });
    api('/groups/join/info', { method: 'POST', body: { code: c } }).then((info) => setSheet({ kind: 'groupjoin', code: c, info })).catch((e) => { setSheet(null); say(e.message); });
  }
  const joinGroup = async (code) => {
    const r = await api('/groups/join', { method: 'POST', body: { code } });
    if (r.member) { setSheet(null); await openKhata(r.khata.id); say(`${r.khata.name} group mein aa gaye`); }
    else { setSheet(null); say('Darkhwast bhej di. Admin manzoor karega to group khul jayega.'); }
  };
  const createGroup = async (name, invite) => {
    const r = await api('/groups', { method: 'POST', body: { name, invite } });
    setSheet(null); await openKhata(r.khata.id);
    say(r.invited ? `Group ban gaya. ${r.invited} doston ko dawat gayi` : 'Group ban gaya. Ab log bulao');
  };
  const gcall = async (path, body, msg) => { const r = await api(path, { method: 'POST', body: body || {} }); await sync.pull(); if (msg) say(msg); return r; };
  const shareText = async (text) => {
    if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
  };
  const shareGroupLink = async (ghost) => {
    try {
      const r = await api(`/groups/${group.id}/link`, { method: 'POST', body: ghost ? { ghost: ghost.id } : {} });
      await shareText(ghost
        ? `Assalam o Alaikum ${ghost.name}! "${group.name}" ka hisaab Dosti Khata par hai. Yeh link kholo, aap ka hissa aap ke naam ho jayega:\n${r.url}`
        : `"${group.name}" group ka hisaab Dosti Khata par. Yeh link khol kar shamil ho jao:\n${r.url}`);
    } catch (e) { say(e.message); }
  };
  const saveNick = async (nickname) => {
    await api(`/khatas/${active.id}/nickname`, { method: 'PUT', body: { nickname } });
    await sync.pull(); setSheet(null); say(nickname ? 'Naam save ho gaya' : 'Asli naam wapis');
  };

  // Pehli dafa: aam accounts khud ban jayen (0 raqam). Sirf jab server se hisaab aa chuka ho aur bilkul khaali ho.
  useEffect(() => {
    const m = sync.mine;
    if (!me || !token || !LS.get('khata.mine') || !m || m.accounts?.length || m.ptx?.length || m.prefs?.starters || sync.queue.some((o) => o.col === 'accounts')) return;
    (async () => {
      for (const st of STARTERS) await sync.enqueue({ col: 'accounts', kind: 'create', key: `start-${me}-${st.key}`, body: { name: st.name, kind: st.kind, currency: st.currency, opening: 0, archived: false, purpose: 'daily' } });
      await sync.enqueue({ col: 'prefs', kind: 'create', key: 'prefs', body: { ...(m.prefs || {}), starters: true } });
    })();
  }, [sync.mine, me, token]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!token || !me) return <Welcome people={people} colors={COLORS} onLogin={login} error={loginErr} busy={busy} onGoogle={googleLogin} onGuest={guestLogin} welcomeErr={welcomeErr} />;
  if (locked && lockOn) return <AppLockScreen name={names[me]} google={!!profile?.google} onUnlock={() => setLocked(false)} onLogout={logout} />;
  if (!data && !sync.online) return <div className="boot"><p className="boot-msg">Pehli dafa ke liye internet chahiye. Net on kar ke dobara kholo.</p></div>;
  if (!data) return <div className="boot"><span className="spinner" /></div>;

  const byId = Object.fromEntries(data.entries.map((e) => [e._id, e]));
  const open = (e) => setSheet({ kind: 'detail', entry: byId[e._id] || e });
  const pending = sync.queue.length;
  const byKey = Object.fromEntries(data.entries.map((e) => [e.clientId || e._id, e]));
  const add = (kind, opts = {}) => { haptic(); setSheet({ kind, ...opts }); };
  const balance = data.balance;
  const common = { me, otherId, names, colors, newKeys };

  const otherName = active ? active.name : undefined;
  const goShared = (id) => { setMode('dosti'); setActiveKRaw(id); LS.set('khata.active', id); setTabs2((t) => ({ ...t, dosti: 'khata' })); };
  const openTxn = (t) => (t.synthetic ? (byKey[t.entryId] ? open(byKey[t.entryId]) : null) : setSheet({ kind: 'ptx', row: t }));
  const pdf = async (period) => {
    say('PDF ban raha hai...');
    try {
      const { exportPdf } = await import('./mine/pdf.js');
      const range = period && period.kind !== 'all' ? { from: period.from, to: period.to, label: periodLabel(period) } : null;
      const r = await exportPdf({ name: names[me], mine: mera.mine, balances: mera.balances, people: mera.people, worth: mera.worth, shared: active ? data : null, me, names, rates: mera.rates, spend: mera.spend, allTx: mera.allTx, range, reportRange: mera.reportRange });
      if (r !== 'cancel') say(r === 'shared' ? 'PDF tayyar' : 'PDF download ho gaya');
    } catch (e) { say('PDF nahi bana: ' + e.message); }
  };
  // Home ka refresh: server se sab dobara + naya rate
  const refreshAll = async () => {
    if (!navigator.onLine) { say('Net nahi hai. Jo phone mein hai woh dikh raha hai, net aate hi khud sync hoga.'); return false; }
    try {
      await sync.flush();
      if (!(await sync.pull())) throw new Error('pull');
      if (needLive) { const r = await api('/rates'); if (r?.rates) { setLive(r); LS.set('khata.rates', r); } }
      haptic([12, 40, 12]); say('Sab refresh ho gaya ✓'); return true;
    } catch { say('Refresh nahi hua, thori der baad dobara dabao'); return false; }
  };
  // ---- Backup ----
  const makeBackup = () => buildBackup({ me, names, mine: mera.mine, rows: data.rows });
  const restoreBackup = async (b) => {
    const have = (list) => new Set(list.flatMap((x) => [String(x.clientId || ''), String(x._id || '')]).filter(Boolean));
    let n = 0;
    for (const col of ['accounts', 'contacts', 'ptx', 'links']) {
      const cur = have(mera.mine[col] || []);
      for (const x of b.mine[col] || []) {
        const key = String(x.clientId || x._id || '');
        if (!key || cur.has(key)) continue; // pehle se hai: chhoro
        const { _id, clientId, owner, createdAt, updatedAt, __v, pending, ...body } = x;
        await sync.enqueue({ col, kind: 'create', key, body }); n++;
      }
    }
    const curE = have(allRows || []);
    for (const e of b.shared || []) {
      const key = String(e.clientId || e._id || '');
      if (!key || curE.has(key) || e.createdBy !== me) continue;
      const { _id, clientId, createdBy, createdAt, updatedAt, __v, fileId, fileUrl, fileKey, confirmedAt, confirmedBy, ...body } = e;
      body.khataId = e.khataId || 'k_legacy';
      if (body.type === 'expense') body.owed = Number(body.shares?.[idsFor(body.khataId).find((p) => p !== body.paidBy)] || 0); // server ko hissa chahiye
      await sync.enqueue({ kind: 'create', key, body }); n++;
    }
    const p = b.mine.prefs || {};
    if (!mera.budget && p.budget || (p.customCats || []).some((c) => !prefsBase.customCats.some((x) => x.id === c.id))) {
      await sync.enqueue({ col: 'prefs', kind: 'create', key: 'prefs', body: { ...prefsBase, budget: prefsBase.budget || p.budget || 0, catBudgets: { ...(p.catBudgets || {}), ...prefsBase.catBudgets }, customCats: [...prefsBase.customCats, ...(p.customCats || []).filter((c) => !prefsBase.customCats.some((x) => x.id === c.id))], rates: { ...(p.rates || {}), ...prefsBase.rates } } }); n++;
    }
    return n;
  };
  const pickRange = (value, onApply) => setSheet({ kind: 'range', value, onApply });
  const P = mera.mine.prefs || {};
  const prefsBase = { rates: P.rates || {}, manual: P.manual || [], budget: Number(P.budget) || 0, customCats: P.customCats || [], catBudgets: P.catBudgets || {}, saveGoal: Number(P.saveGoal) || 0, efMonths: Number(P.efMonths) || 6, warnAt: Number(P.warnAt) || 80, starters: !!P.starters };
  const addCategory = (c) => { sync.enqueue({ col: 'prefs', kind: 'create', key: 'prefs', body: { ...prefsBase, customCats: [...prefsBase.customCats, c] } }); haptic(10); say(`"${c.label}" category ban gayi`); };
  const savePrefs = async (b, msg) => { await sync.enqueue({ col: 'prefs', kind: 'create', key: 'prefs', body: { ...prefsBase, ...b } }); setSheet(null); doneMsg(msg); };
  // Account hatao: paise hon to nahi. Purana len-den ho to mitao nahi, band karo (warna purane kharche ghalat currency mein gine jate: USDT ka 10 = Rs 10)
  const dropAccount = async (a, fromHome) => {
    const b = mera.balances[idOf(a)] || 0; // paise wala account hataya to kul paisa ghalat ho jayega
    if (Math.abs(b) >= 0.01) { say(`Is account mein abhi ${b.toLocaleString('en-PK')} ${a.currency || 'PKR'} hain. Pehle transfer ya "Balance theek karo" se 0 karo, phir hatao.`); return false; }
    haptic(10);
    const used = mera.allTx.some((t) => t.accountId === idOf(a) || t.toAccountId === idOf(a)) || mera.mine.links.some((l) => l.accountId === idOf(a));
    if (used) { await mSave('accounts', { ...a, archived: true }, a); doneMsg(fromHome ? `${a.name} hata diya (purana hisaab mehfooz, Accounts mein "Band accounts")` : 'Account band ho gaya (purana hisaab mehfooz)'); return true; }
    await mRemove('accounts', a); doneMsg(fromHome ? `${a.name} hata diya. "Naya" se dobara bana sakte ho.` : 'Account hata diya');
    return true;
  };
  // Khata chukao: ek hi dost ho to seedha us ka "paise bheje" (poora baqi bhara hua), warna chuno
  const settle = (k) => { goShared(k.id); setTimeout(() => setSheet({ kind: 'payment', clear: true }), 60); };
  const openSettle = () => (dueKhate.length === 1 ? settle(dueKhate[0]) : setSheet({ kind: 'settle' }));
  const mcommon = { mine: mera.mine, otherName: otherName || (khataList.length === 1 ? khataList[0].name : undefined), rates: mera.rates, live, onRates: () => setSheet({ kind: 'rates' }), onNewAccount: () => setSheet({ kind: 'account-edit' }), onOpenAccount: (a) => setSheet({ kind: 'account', row: a }), onAdd: (type) => setSheet({ kind: 'ptx', preset: { type } }) };

  const screens = mode === 'dosti' ? {
    home: <Home data={data} {...common} onAdd={add} onOpen={open} goKhata={() => setTab('khata')}
      canInstall={!standalone && !installHidden} onInstall={install}
      onDismissInstall={() => { setInstallHidden(true); LS.set('khata.installHidden', true); }}
      onConfirm={confirm}
      canNotify={pushState.supported && !pushState.on && !LS.get('khata.notifyHidden')} onNotify={notifyToggle} />,
    khata: <Khata data={data} {...common} onOpen={open} month={khataMonth} setMonth={setKhataMonth} />,
    mahina: <Mahina data={data} {...common} setMonth={setMonth} />,
    activity: <ActivityView activity={data.activity} me={me} ids={ids} names={names} colors={colors} byKey={byKey} onOpen={open} />,
  } : {
    home: <MeraHome {...mcommon} allTx={mera.allTx} balances={mera.balances} report={mera.report} worth={mera.worth} owedToMe={mera.owedToMe} iOwe={mera.iOwe} budget={mera.budget} catBudgets={mera.catBudgets} onBudget={() => setSheet({ kind: 'budget' })}
      onOpenTxn={openTxn} onAll={() => setTab('txns')} onGo={setTab} onRefresh={refreshAll} onSettle={dueKhate.length ? openSettle : null}
      onRemoveAccount={(a) => dropAccount(a, true)} />,
    txns: <MeraTxns {...mcommon} allTx={mera.allTx} period={tPeriod} setPeriod={setTPeriod} onPick={() => pickRange(tPeriod, setTPeriod)} onOpen={openTxn} onPdf={(p) => setSheet({ kind: 'pdf', period: p })} />,
    accounts: <MeraAccounts {...mcommon} balances={mera.balances} worth={mera.worth} owedToMe={mera.owedToMe} iOwe={mera.iOwe} allTx={mera.allTx} onGo={setTab}
      onRestore={async (a) => { await mSave('accounts', { ...a, archived: false }, a); doneMsg(`${a.name} wapas khul gaya`); }} />,
    budget: coach && <BudgetPage coach={coach} budget={mera.budget} catBudgets={mera.catBudgets} prefs={P} reportFor={mera.reportFor}
      onEdit={() => setSheet({ kind: 'budget' })} onSuggest={(sg) => setSheet({ kind: 'budget', suggest: sg })} onSavePrefs={(b, msg) => savePrefs(b, msg)} onAccounts={() => setTab('accounts')} />,
    analytics: <MeraAnalytics {...mcommon} period={aPeriod} setPeriod={setAPeriod} onPick={() => pickRange(aPeriod, setAPeriod)} reportRange={mera.reportRange} reportFor={mera.reportFor}
      budget={mera.budget} catBudgets={mera.catBudgets} onBudget={() => setTab('budget')} minDate={mera.minDate} onPdf={(p) => setSheet({ kind: 'pdf', period: p })}
      coach={coach} me={me} online={sync.online} onAccounts={() => setTab('accounts')} allTx={mera.allTx} />,
    people: <MeraPeople {...mcommon} people={mera.people} dostKhate={khataList} me={me} onOpenContact={(c) => setSheet({ kind: 'contact', row: c })} onNewContact={() => setSheet({ kind: 'contact-edit' })} onOpenShared={goShared} />,
  };

  const s = sheet;
  const linkAccounts = mera.mine.accounts.filter((a) => !a.archived && (a.currency || 'PKR') === 'PKR');
  const lastAcc = linkAccounts.some((a) => idOf(a) === LS.get('khata.lastAcc')) ? LS.get('khata.lastAcc') : '';
  const formProps = { ...common, busy, accounts: s?.batchIndex != null ? undefined : linkAccounts, linkInit: lastAcc };
  let sheetTitle = '', sheetBody = null;
  const aiProps = s?.prefill ? { prefill: s.prefill, ai: s.ai } : {};
  const inBatch = s?.batchIndex != null && batch;
  const backToBatch = (body) => {
    const items = batch.items.map((it, j) => (j === s.batchIndex ? { ...it, form: { ...it.form, ...body }, missing: [], assumed: [] } : it));
    setBatch({ ...batch, items }); setSheet({ kind: 'batch' });
  };
  const saveOrBatch = (b) => (inBatch ? backToBatch(b) : save(b));
  if (inBatch) aiProps.saveLabel = 'Theek hai, list mein wapas';
  if (s?.kind === 'expense') { sheetTitle = 'Naya kharcha'; sheetBody = <ExpenseForm {...formProps} {...aiProps} onSave={saveOrBatch} />; }
  if (s?.kind === 'loan') { sheetTitle = 'Qarz'; sheetBody = <PaymentForm {...formProps} {...aiProps} loan balance={balance} onSave={saveOrBatch} />; }
  if (s?.kind === 'payment') { sheetTitle = 'Paise bheje'; sheetBody = <PaymentForm {...formProps} {...aiProps} balance={balance} prefillClear={s.clear} onSave={saveOrBatch} />; }
  if (s?.kind === 'ai') {
    sheetTitle = 'Bol kar likho';
    sheetBody = <VoiceEntry otherName={names[otherId]} khataId={activeK} online={sync.online}
      onResult={(r) => {
        if (r.items.length > 1) {
          setBatch({ transcript: r.transcript, items: r.items.map((it, i) => ({ ...it, id: i + '-' + Date.now() })) });
          setSheet({ kind: 'batch' });
        } else {
          const it = r.items[0];
          setSheet({ kind: it.form.type, prefill: it.form, ai: { transcript: r.transcript, assumed: it.assumed, missing: it.missing, question: r.question } });
        }
      }} />;
  }
  if (s?.kind === 'batch' && batch) {
    sheetTitle = 'AI ki entries';
    sheetBody = <BatchReview items={batch.items} transcript={batch.transcript} {...common}
      onEdit={(i) => { const it = batch.items[i]; setSheet({ kind: it.form.type, prefill: it.form, ai: { transcript: batch.transcript, assumed: it.assumed, missing: it.missing, question: '' }, batchIndex: i }); }}
      onRemove={(i) => { const items = batch.items.filter((_, j) => j !== i); if (!items.length) { setBatch(null); setSheet(null); } else setBatch({ ...batch, items }); }}
      onSaveAll={async () => {
        const list = batch.items.filter((it) => itemOk(it.form));
        for (const it of list) await sync.enqueue({ kind: 'create', key: newId(), body: { ...it.form, time: it.form.time || nowTime(), khataId: activeK || 'k_legacy' } });
        haptic(15); setBatch(null); setSheet(null);
        say(`${list.length} entries save ho gayi` + (navigator.onLine ? '' : '. Net aate hi sync hongi'));
      }} />;
  }
  if (s?.kind === 'detail') {
    sheetTitle = { payment: 'Payment', loan: 'Qarz', expense: 'Kharcha' }[s.entry.type];
    const k = keyOf(s.entry);
    sheetBody = <EntryDetail e={s.entry} {...common} byId={byId} onOpen={open} onConfirm={confirm} onEdit={() => setSheet({ kind: 'edit', entry: s.entry })}
      extra={<AccountLink accounts={linkAccounts} value={mera.linkOf[k] || ''} dir={flowOf(s.entry, me)} onChange={async (v) => { await setLink(k, v); haptic(10); doneMsg(v ? 'Account se jod diya' : 'Account se hata diya'); }} />} />;
  }
  if (s?.kind === 'edit') {
    sheetTitle = 'Entry badlo';
    sheetBody = s.entry.type !== 'expense'
      ? <PaymentForm {...formProps} linkInit={mera.linkOf[keyOf(s.entry)] || ''} loan={s.entry.type === 'loan'} balance={balance} initial={s.entry} onSave={(b) => save(b, s.entry)} onDelete={() => remove(s.entry)} />
      : <ExpenseForm {...formProps} linkInit={mera.linkOf[keyOf(s.entry)] || ''} initial={s.entry} onSave={(b) => save(b, s.entry)} onDelete={() => remove(s.entry)} />;
  }
  // ---- Mera Hisaab sheets ----
  const mp = { accounts: mera.mine.accounts, contacts: mera.mine.contacts, balances: mera.balances, ledger: mera.people, onCreateAccount: quickAccount, onCreateContact: quickContact, onSettle: dueKhate.length ? openSettle : null };
  if (s?.kind === 'ptx') {
    sheetTitle = s.row ? 'Len-den badlo' : 'Mera len-den';
    sheetBody = <TxnForm key={s.row ? idOf(s.row) : 'new-' + (s.preset?.type || '')} {...mp} rates={mera.rates} onCreateCategory={addCategory} initial={s.row} preset={s.preset}
      onSave={async (b) => { await mSave('ptx', b, s.row); haptic(12); setSheet(s.back || null); doneMsg(s.row ? 'Tabdeeli save ho gayi' : 'Save ho gaya'); }}
      onDelete={async () => { await mRemove('ptx', s.row); setSheet(s.back || null); doneMsg('Delete ho gaya'); }} />;
  }
  if (s?.kind === 'account') {
    const a = mera.mine.accounts.find((x) => idOf(x) === idOf(s.row)) || s.row;
    sheetTitle = a.name;
    sheetBody = <AccountDetail a={a} balance={mera.balances[idOf(a)] || 0} mine={mera.mine} allTx={mera.allTx} rates={mera.rates} otherName={otherName}
      onOpen={(t) => (t.synthetic ? openTxn(t) : setSheet({ kind: 'ptx', row: t, back: s }))} onAdd={(type) => setSheet({ kind: 'ptx', preset: { type, accountId: idOf(a) }, back: s })}
      onAdjust={() => setSheet({ kind: 'ptx', preset: { type: 'adjust', accountId: idOf(a) }, back: s })} onEdit={() => setSheet({ kind: 'account-edit', row: a })} />;
  }
  if (s?.kind === 'account-edit') {
    sheetTitle = s.row ? 'Account badlo' : 'Naya account';
    sheetBody = <AccountForm initial={s.row} onSave={async (b) => { await mSave('accounts', b, s.row); setSheet(null); doneMsg(s.row ? 'Account badal gaya' : 'Account ban gaya'); }}
      onDelete={async () => {
        if (await dropAccount(s.row)) setSheet(null);
      }} />;
  }
  if (s?.kind === 'contact') {
    const c = mera.mine.contacts.find((x) => idOf(x) === idOf(s.row)) || s.row;
    sheetTitle = c.name;
    sheetBody = <ContactDetail rates={mera.rates} c={c} ledger={mera.people[idOf(c)]} mine={mera.mine}
      onOpen={(t) => setSheet({ kind: 'ptx', row: mera.mine.ptx.find((x) => idOf(x) === idOf(t)) || t, back: s })}
      onAdd={(type) => setSheet({ kind: 'ptx', preset: { type, contactId: idOf(c) }, back: s })} onEdit={() => setSheet({ kind: 'contact-edit', row: c })} />;
  }
  if (s?.kind === 'contact-edit') {
    sheetTitle = s.row ? 'Banda badlo' : 'Naya banda';
    sheetBody = <ContactForm initial={s.row} onSave={async (b) => { await mSave('contacts', b, s.row); setSheet(null); doneMsg('Save ho gaya'); }}
      onDelete={async () => {
        if (Object.keys(mera.people[idOf(s.row)]?.balance || {}).length) { say('Is bande ka hisaab abhi baqi hai. Pehle barabar karo, phir hatao.'); return; }
        await mRemove('contacts', s.row); setSheet(null); doneMsg('Hata diya');
      }} />;
  }
  if (s?.kind === 'rates') {
    sheetTitle = 'Currency rate';
    sheetBody = <RatesForm prefs={mera.mine.prefs} accounts={mera.mine.accounts} extra={loanCurs} live={live} onSave={(b) => savePrefs(b, 'Rate save ho gaya')} />;
  }
  if (s?.kind === 'range') { sheetTitle = 'Muddat chuno'; sheetBody = <RangePicker value={s.value} onApply={(p) => { s.onApply(p); setSheet(null); }} />; }
  if (s?.kind === 'pdf') {
    sheetTitle = 'PDF report';
    const p = s.period || periodOf('month');
    sheetBody = (
      <div className="pdf-sheet">
        <div className="pdf-now"><FileDown size={22} /><span><b>{p.kind === 'all' ? 'Shuru se ab tak' : periodLabel(p)}</b><small>Is muddat ke saare len-den, kharche ka hisaab, accounts aur khate</small></span></div>
        <button className="btn primary wide" onClick={() => { setSheet(null); pdf(p); }}><FileDown size={18} /> PDF banao</button>
        <p className="chooser-sep">Ya doosri muddat chuno</p>
        <RangePicker value={p} applyLabel="Is muddat ki PDF banao" onApply={(np) => { setSheet(null); pdf(np); }} />
      </div>
    );
  }
  if (s?.kind === 'budget') {
    sheetTitle = 'Mahine ka budget';
    sheetBody = <BudgetForm key={s.suggest ? 'sug' : 'own'} budget={s.suggest?.budget ?? mera.budget} catBudgets={s.suggest?.catBudgets ?? mera.catBudgets} suggested={!!s.suggest} report={mera.reportFor(thisMonth())} onSave={(b) => savePrefs(b, b.budget || Object.keys(b.catBudgets).length ? 'Budget save ho gaya' : 'Budget hata diya')} />;
  }
  if (s?.kind === 'backup') { sheetTitle = 'Backup'; sheetBody = <BackupSheet me={me} makeBackup={makeBackup} onRestore={restoreBackup} say={say} />; }
  if (s?.kind === 'payout') { sheetTitle = 'Business payout'; sheetBody = <PayoutSheet accounts={mera.mine.accounts} say={say} />; }
  if (s?.kind === 'more') {
    sheetTitle = 'Aur';
    const go = (t) => { setTab(t); setSheet(null); };
    sheetBody = (
      <div className="more-grid">
        {[
          ['Khate', 'Logon ka len-den', Users, () => go('people'), 'm-loan'],
          ['Analytics', 'Charts aur hisaab', BarChart3, () => go('analytics'), 'm-mv2'],
          ['PDF report', 'Kisi bhi muddat ki', FileDown, () => setSheet({ kind: 'pdf', period: tPeriod }), 'm-out'],
          ['Budget', mera.budget ? `Rs ${Math.round(mera.budget).toLocaleString('en-PK')} mahina` : 'Kharche ki had', Target, () => go('budget'), 'm-in'],
          ['Money Manager', 'Hafte ka hisaab, plan', Sparkles, () => go('analytics'), 'm-mv'],
          ['Currency rate', 'USDT, dollar', Coins, () => setSheet({ kind: 'rates' }), 'm-mv'],
          ['Backup', 'Phone mein save', ShieldCheck, () => setSheet({ kind: 'backup' }), 'm-in'],
          member && ['Business payout', 'Khud aamdani', Link2, () => setSheet({ kind: 'payout' }), 'm-mv2'],
          ['Mera account', 'Google, PIN, notifications', UserRound, () => setSheet({ kind: 'settings' }), 'm-gray'],
        ].filter(Boolean).map(([l, d, I, fn, c], i) => (
          <motion.button key={l} whileTap={{ scale: 0.95 }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.035 }} onClick={fn}>
            <span className={'entry-icon ' + c}><I size={21} /></span><strong>{l}</strong><small>{d}</small>
          </motion.button>
        ))}
      </div>
    );
  }

  if (s?.kind === 'chooser') {
    sheetTitle = 'Kya likhna hai?';
    sheetBody = (
      <div className="chooser">
        <div className="ai-choice soon" aria-disabled="true">
          <span className="ch-icon ai"><Mic size={22} /></span>
          <span><strong>Bol kar likho <em className="soon-badge">Jald aa raha hai</em></strong><small>Bolo aur AI form bhar dega. Abhi haath se likho.</small></span>
        </div>
        <motion.button whileTap={{ scale: 0.97 }} onClick={() => setSheet({ kind: 'expense' })}>
          <span className="ch-icon"><Receipt size={22} /></span>
          <span><strong>Kharcha</strong><small>Kisi ne doosre ke liye paise diye: sabzi, khana, program, kuch bhi</small></span>
        </motion.button>
        <motion.button whileTap={{ scale: 0.97 }} onClick={() => setSheet({ kind: 'payment' })}>
          <span className="ch-icon pay"><ArrowUpRight size={22} /></span>
          <span><strong>Paise bheje</strong><small>Hisaab clear karne ke liye ek ne doosre ko paise bheje</small></span>
        </motion.button>
        <motion.button whileTap={{ scale: 0.97 }} onClick={() => setSheet({ kind: 'loan' })}>
          <span className="ch-icon loan"><HandCoins size={22} /></span>
          <span><strong>Qarz</strong><small>{names[otherId]} ke saath udhaar, jo wapas karna hai</small></span>
        </motion.button>
      </div>
    );
  }
  if (s?.kind === 'mchooser') {
    sheetTitle = 'Mera len-den';
    sheetBody = (
      <div className="mchooser">
        {[
          ['expense', 'Kharcha', 'Paise kharch hue', ArrowUpRight, 'out'], ['income', 'Aamdani', 'Tankhwah, freelance, kuch bhi', ArrowDownLeft, 'in'],
          ['transfer', 'Transfer', 'Ek account se doosre mein', ArrowLeftRight, 'mv'], ['lend', 'Qarz diya', 'Kisi ko udhaar diya', HandCoins, 'out'],
          ['got_back', 'Wapas mila', 'Diya hua qarz wapas aaya', Undo2, 'in'], ['borrow', 'Qarz liya', 'Kisi se udhaar liya', HandCoins, 'in'],
        ].map(([t, l, d, I, c], i) => (
          <motion.button key={t} whileTap={{ scale: 0.96 }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
            onClick={() => setSheet({ kind: 'ptx', preset: { type: t } })}>
            <span className={'entry-icon m-' + c}><I size={20} /></span><strong>{l}</strong><small>{d}</small>
          </motion.button>
        ))}
        {dueKhate.length > 0 && <button className="mchooser-link settle" onClick={openSettle}><HandCoins size={16} /> Dost ka khata chukana hai? (kharcha nahi, alag likho)</button>}
        {active
          ? <button className="mchooser-link" onClick={() => { setMode('dosti'); setSheet({ kind: 'chooser' }); }}><Users size={16} /> {active.name} ke saath wala kharcha? Dosti khata mein likho</button>
          : khataList.length > 0 && <button className="mchooser-link" onClick={() => { setSheet(null); setMode('dosti'); }}><Users size={16} /> Kisi dost ke saath wala kharcha? Dosti khata mein likho</button>}
      </div>
    );
  }
  if (s?.kind === 'settle') {
    sheetTitle = 'Khata chukao';
    sheetBody = (
      <div className="form">
        <p className="hint">Dost ko hisaab ke paise bhejna kharcha nahi: asal kharcha (khana, petrol...) khate mein pehle hi aap ke hisse ke saath gina ja chuka. Yahan se bhejo to account se paise katenge aur khata barabar hoga, kharcha do dafa nahi ginega.</p>
        <div className="entries">
          {dueKhate.map((k) => (
            <button key={k.id} className="entry" onClick={() => settle(k)}>
              <span className="who-av sm" style={{ '--c': k.color }}>{k.name[0]}</span>
              <span className="entry-main"><span className="entry-title">{k.name}</span><span className="entry-sub neg">Aap ne Rs {Math.round(k.dene).toLocaleString('en-PK')} dene hain</span></span>
              <ChevronRight size={18} className="muted-i" />
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (s?.kind === 'install') { sheetTitle = 'Phone par lagao'; sheetBody = <InstallGuide prompt={installEvt} onPrompt={install} />; }
  if (s?.kind === 'pin') { sheetTitle = 'PIN badlo'; sheetBody = <PinForm busy={busy} onSave={changePin} />; }
  if (s?.kind === 'logoutall') {
    sheetTitle = 'Baqi sab phones se log out?';
    sheetBody = (
      <div className="form">
        <p className="sheet-text">Is ke ilawa har phone / browser par aap ka account band ho jayega. Wahan dobara login karna hoga.</p>
        <button className="btn danger sure wide" disabled={busy} onClick={async () => {
          setBusy(true);
          try { const r = await api('/account/logout-all', { method: 'POST' }); LS.set('khata.token', r.token); setToken(r.token); setSheet(null); say('Baqi sab phones se log out ho gaya'); }
          catch (e) { say(e.message); } finally { setBusy(false); }
        }}>Haan, sab se log out karo</button>
      </div>
    );
  }
  if (s?.kind === 'newgroup') { sheetTitle = 'Naya group'; sheetBody = <NewGroupForm friends={friends} onCreate={createGroup} />; }
  if (group && s?.kind === 'gexpense') { sheetTitle = s.entry ? 'Kharcha badlo' : 'Group ka kharcha'; sheetBody = <GroupExpenseForm k={group} me={me} busy={busy} initial={s.entry} onSave={(b) => save(b, s.entry)} onDelete={s.entry ? () => remove(s.entry) : undefined} />; }
  if (group && s?.kind === 'gpayment') { sheetTitle = s.entry ? 'Payment badlo' : 'Paise diye'; sheetBody = <GroupPaymentForm k={group} me={me} busy={busy} initial={s.entry} prefill={s.prefill} onSave={(b) => save(b, s.entry)} onDelete={s.entry ? () => remove(s.entry) : undefined} />; }
  if (group && s?.kind === 'gdetail') { sheetTitle = s.entry.type === 'expense' ? 'Kharcha' : 'Payment'; sheetBody = <GroupEntryDetail e={s.entry} k={group} me={me} onConfirm={confirm} onDelete={remove} onEdit={(e) => setSheet({ kind: e.type === 'expense' ? 'gexpense' : 'gpayment', entry: e })} />; }
  if (group && s?.kind === 'groupinfo') {
    sheetTitle = 'Group';
    sheetBody = <GroupInfo k={group} me={me} friends={friends}
      onRename={(name) => api(`/groups/${group.id}`, { method: 'PUT', body: { name } }).then(() => sync.pull())}
      onInvite={(ids) => gcall(`/groups/${group.id}/invite`, { invite: ids }, 'Dawat bhej di')}
      onGhost={(name) => gcall(`/groups/${group.id}/ghost`, { name }, `${name} jud gaya`)}
      onApprove={(uid, ghost) => gcall(`/groups/${group.id}/pending/${uid}/approve`, { ghost }, 'Shamil kar liya')}
      onReject={(uid) => gcall(`/groups/${group.id}/pending/${uid}/reject`, {}, 'Darkhwast hata di')}
      onRemove={(p) => gcall(`/groups/${group.id}/remove/${p.id}`, {}, `${p.name} ko nikal diya`)}
      onLeave={async () => { await api(`/groups/${group.id}/leave`, { method: 'POST' }); setSheet(null); setActiveK(null); await sync.pull(); say('Group chhor diya'); }}
      onShareLink={() => shareGroupLink()} onClaimLink={(g) => shareGroupLink(g)}
      onShowQr={() => setSheet({ kind: 'groupqr' })} />;
  }
  if (group && s?.kind === 'groupqr') { sheetTitle = group.name; sheetBody = <GroupQr id={group.id} name={group.name} />; }
  if (s?.kind === 'groupjoin') { sheetTitle = 'Group ki dawat'; sheetBody = s.info ? <GroupJoin info={s.info} onJoin={() => joinGroup(s.code)} onOpen={(id) => { setSheet(null); openKhata(id); }} onDone={() => setSheet(null)} /> : <div className="qr-box"><span className="spinner" /></div>; }
  if (s?.kind === 'addfriend') {
    sheetTitle = 'Dost jodo';
    sheetBody = <AddFriendMenu onPick={(id) => (id === 'whatsapp' ? (setSheet(null), shareLink()) : setSheet({ kind: id }))} />;
  }
  if (s?.kind === 'myqr') { sheetTitle = 'Mera QR'; sheetBody = <MyQr name={names[me]} onScanInstead={() => setSheet({ kind: 'scan' })} />; }
  if (s?.kind === 'scan') { sheetTitle = 'QR scan karo'; sheetBody = <QrScan onCode={openCode} />; }
  if (s?.kind === 'byuser') { sheetTitle = 'Username se'; sheetBody = <TextForm prefix="@" initial="" label="Dost ka username" hint="Dost apna username app ki Settings mein dekh sakta hai. Us ko request jayegi, qabool karega to khata shuru." saveText="Request bhejo" onSave={requestUser} />; }
  if (s?.kind === 'paste') {
    sheetTitle = 'Link ya code';
    sheetBody = <TextForm initial="" label="Link ya code" hint="WhatsApp wala poora link yahan paste karo." saveText="Aage" onSave={async (v) => {
      const c = codeFrom(v);
      if (!c) throw new Error('Yeh link sahi nahi lag raha. Poora link copy karke daalo.');
      openCode(c);
    }} />;
  }
  if (s?.kind === 'linkaccept') { sheetTitle = 'Khata ki dawat'; sheetBody = <LinkAccept code={s.code} onAccept={acceptLink} onDone={() => setSheet(null)} />; }
  if (s?.kind === 'khatainfo' && active) {
    sheetTitle = 'Khata';
    sheetBody = (
      <div className="form">
        <div className="me-card" style={{ '--c': active.color }}>
          <span className="who-av">{active.name[0]}</span>
          <div><strong>{active.name}</strong><small>{active.other.username ? '@' + active.other.username : ''}{active.nickname ? ` · Asli naam: ${active.other.name}` : ''}</small></div>
        </div>
        <TextForm initial={active.nickname || ''} label="Aap ke liye naam (nickname)" hint="Sirf aap ko nazar aayega. Khali chhoro to asli naam." saveText="Naam save karo" allowEmpty onSave={saveNick} />
      </div>
    );
  }
  if (s?.kind === 'glink') {
    sheetTitle = 'Google se jodo';
    sheetBody = (
      <div className="form">
        <p className="sheet-text">Google jodne se aap ka sara hisaab is Google account ke saath mehfooz ho jayega. Naye phone par isi Google se login karo, sab wapis.</p>
        <GoogleButton onCredential={linkGoogle} />
        {busy && <p className="hint">Jod rahe hain...</p>}
      </div>
    );
  }
  if (s?.kind === 'gconflict') {
    sheetTitle = 'Yeh Google pehle se istemal mein hai';
    sheetBody = (
      <div className="form">
        <p className="sheet-text"><b>{s.email}</b> se pehle hi ek Dosti Khata account bana hua hai. Kya karna hai?</p>
        <button className="btn primary wide" disabled={busy} onClick={() => switchToGoogle(s.credential)}>Purana account kholo</button>
        <p className="hint warn-text">Us account ka sara data is phone par aa jayega. Is phone par abhi wali entries us mein nahi jayengi.</p>
        <button className="btn ghost wide" onClick={() => { setSheet(null); say('Theek hai. Yeh account chalta rahega. Kisi aur Google se jod sakte ho.'); }}>Naya hi chalne do</button>
        <p className="hint">Is account ko phir kisi doosre Google se jodna hoga.</p>
      </div>
    );
  }
  if (s?.kind === 'username') { sheetTitle = 'Username'; sheetBody = <TextForm prefix="@" initial={profile?.username || ''} hint="3 se 20 huroof: a-z, 0-9, _ ya . Dost isi username se aap ko dhoondenge." label="Username" onSave={(v) => saveProfile('/account/username', { username: v }, 'Username badal gaya')} />; }
  if (s?.kind === 'myname') { sheetTitle = 'Naam'; sheetBody = <TextForm initial={profile?.name || ''} label="Aap ka naam" hint="Yeh naam doston ko nazar aayega." onSave={(v) => saveProfile('/account/name', { name: v }, 'Naam badal gaya')} />; }
  if (s?.kind === 'applock') { sheetTitle = 'App lock'; sheetBody = <AppLockForm google={!!profile?.google} onDone={() => { setLockOn(true); setSheet(null); say('App lock lag gaya'); }} />; }
  if (s?.kind === 'guestout') {
    sheetTitle = 'Log out?';
    sheetBody = (
      <div className="form">
        <p className="sheet-text warn-text">Aap ka account Google se juda nahi. Log out kiya to yeh sara data wapis nahi milega.</p>
        <button className="btn primary wide" onClick={() => setSheet({ kind: 'glink' })}>Pehle Google jodo</button>
        <button className="btn danger sure wide" onClick={() => { setSheet(null); logout(); }}>Phir bhi log out karo</button>
      </div>
    );
  }
  if (s?.kind === 'settings') {
    sheetTitle = 'Mera account';
    sheetBody = (
      <div className="settings">
        <div className="set-appear">
          <span className="set-lbl">Rang (theme)</span>
          <div className="seg three">
            {[['system', 'Phone jaisa'], ['light', 'Roshan'], ['dark', 'Andhera']].map(([id, l]) => <button key={id} type="button" className={'seg-opt plain' + (theme === id ? ' on' : '')} onClick={() => { setTheme(id); setThemeS(id); haptic(8); }}>{l}</button>)}
          </div>
          <span className="set-lbl">Zaban (language)</span>
          <div className="seg three">
            {[['en', 'English'], ['ur', 'اردو'], ['ru', 'Roman Urdu']].map(([id, l]) => <button key={id} type="button" className={'seg-opt plain' + (getLang() === id ? ' on' : '')} onClick={() => setLang(id)}>{l}</button>)}
          </div>
        </div>
        <div className="me-card" style={{ '--c': myColor }}>
          <span className="who-av">{names[me][0]}</span>
          <div><strong>{names[me]}</strong><small>{profile?.username ? '@' + profile.username : 'Aap ka apna account'}{profile?.email ? ' · ' + profile.email : ''}</small></div>
        </div>
        {profile && !profile.google
          ? <button className="set-row accent" onClick={() => setSheet({ kind: 'glink' })}><CloudUpload size={18} /><span className="set-text">Google se jodo<small>Data mehfooz: app delete ho ya phone badle, sab wapis mil jayega</small></span></button>
          : profile && <div className="set-row static"><BadgeCheck size={18} /><span className="set-text">Google juda hua hai<small>{profile.email}</small></span></div>}
        <button className="set-row" onClick={() => setSheet({ kind: 'username' })}><AtSign size={18} /><span className="set-text">Username badlo<small>{profile?.username ? '@' + profile.username : ''} · Dost isi se aap ko dhoondenge</small></span></button>
        {profile && !profile.member && <button className="set-row" onClick={() => setSheet({ kind: 'myname' })}><Pencil size={18} /> Naam badlo</button>}
        {lockOn
          ? <>
            <button className="set-row" onClick={() => setSheet({ kind: 'applock' })}><LockIcon size={18} /> App lock PIN badlo</button>
            <button className="set-row" onClick={() => { clearAppLock(); setLockOn(false); say('App lock hata diya'); }}><LockOpen size={18} /> App lock hatao</button>
          </>
          : <button className="set-row" onClick={() => setSheet({ kind: 'applock' })}><LockIcon size={18} /><span className="set-text">App lock lagao<small>App kholte waqt 4 hindson ka PIN (sirf is phone par)</small></span></button>}
        <button className="set-row" onClick={notifyToggle} disabled={pushState.busy}>
          {pushState.on ? <BellOff size={18} /> : <Bell size={18} />}
          <span className="set-text">{pushState.on ? 'Notifications band karo' : 'Notifications on karo'}<small>{pushState.on ? 'Is phone par aa rahi hain. Android par alag awaaz: Settings > Apps > Dosti Khata > Notifications' : 'Nayi entry, raat 10 baje, aur mahine ki 1 se 5 tareekh ki yaad-dihani'}</small></span>
        </button>
        {pushState.on && <button className="set-row" onClick={async () => { const n = await pushState.test(); say(n ? 'Test notification bheji' : 'Notification nahi gayi'); }}><Bell size={18} /> Test notification bhejo</button>}
        {profile?.legacy && <button className="set-row" onClick={() => setSheet({ kind: 'pin' })}><KeyRound size={18} /> Purana login PIN badlo</button>}
        {!profile?.guest && <button className="set-row" onClick={() => setSheet({ kind: 'logoutall' })}><ShieldCheck size={18} /><span className="set-text">Baqi sab phones se log out<small>Phone gum ho gaya ya shak hai? Sirf yeh phone khula rahega</small></span></button>}
        <button className="set-row" onClick={() => setSheet({ kind: 'backup' })}><ShieldCheck size={18} /> Backup (phone mein save / wapas lao)</button>
        {!standalone && <button className="set-row" onClick={install}><Smartphone size={18} /> {installEvt ? 'App install karo' : 'Phone par app lagao'}</button>}
        <button className="set-row" onClick={() => { sync.flush(); say('Sync ho raha hai'); }}><RefreshCw size={18} /> Abhi sync karo</button>
        <button className="set-row danger" onClick={async () => {
          // Jo kaam abhi server tak nahi gaya, woh log out se pehle bhej do
          if (sync.queue.length) {
            if (!navigator.onLine) { say(`${sync.queue.length} cheezein abhi sync nahi hui. Net on karo, sync hone do, phir log out karo.`); return; }
            await sync.flush();
          }
          if (profile?.guest) { setSheet({ kind: 'guestout' }); return; }
          setSheet(null); logout();
        }}><LogOut size={18} /> Log out</button>
      </div>
    );
  }

  async function notifyToggle() {
    const r = pushState.on ? await pushState.disable() : await pushState.enable();
    if (r) say(r);
  }

  const tabs = mode === 'dosti' ? [
    { id: 'home', label: 'Ghar', icon: HomeIcon },
    { id: 'khata', label: 'Khata', icon: BookOpen },
    { id: 'plus' },
    { id: 'mahina', label: 'Mahina', icon: CalendarDays },
    { id: 'activity', label: 'Badlav', icon: History, badge: unread },
  ] : [
    { id: 'home', label: 'Home', icon: HomeIcon },
    { id: 'txns', label: 'Len-den', icon: ListOrdered },
    { id: 'plus' },
    { id: 'accounts', label: 'Accounts', icon: Landmark },
    { id: 'more', label: 'More', icon: Grip, active: ['analytics', 'people', 'budget'].includes(tab) },
  ];

  return (
    <div className={"app mode-" + mode}>
      <header className="topbar">
        <div className="hello-box">
          <p className="hello">Assalam o Alaikum</p>
          <p className="hello-name">{names[me]}</p>
        </div>
        <ModeSwitch mode={mode} onChange={setMode} otherName="Khate" dot={mode === 'mera' && (unreadAll > 0 || (sync.requests?.incoming?.length || 0) > 0)} />
        <SyncDot online={sync.online} live={sync.live} pending={pending} syncing={sync.syncing} />
        <button className="avatar" style={{ '--c': myColor }} onClick={() => setSheet({ kind: 'settings' })} aria-label="Mera account">{names[me][0]}</button>
      </header>

      <main>
        {profile && !profile.google && !gHide && (
          <motion.div className="bk-due g-due" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
            <CloudUpload size={20} />
            <span><b>Google se jodo</b><small>Warna app delete karne par data chala jayega</small></span>
            <button className="btn small" onClick={() => setSheet({ kind: 'glink' })}>Jodo</button>
            <button className="icon-btn" aria-label="Baad mein" onClick={() => { LS.set('khata.gHide', Date.now()); setGHide(true); }}>×</button>
          </motion.div>
        )}
        {backupDue && (
          <motion.div className="bk-due" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
            <ShieldCheck size={20} />
            <span><b>Backup ka waqt</b><small>Ek tap: file phone ke "Files" mein</small></span>
            <button className="btn small" onClick={async () => { const r = await saveBackup(makeBackup()); if (r !== 'cancel') { LS.set(BK, { ...backupCfg(), last: Date.now() }); setBackupDue(false); say('Backup save ho gaya'); } }}><Download size={15} /> Save</button>
            <button className="icon-btn" aria-label="Baad mein" onClick={() => { LS.set(BK, { ...backupCfg(), last: Date.now() - (backupCfg().every - 1) * 864e5 }); setBackupDue(false); }}>×</button>
          </motion.div>
        )}
        {mode === 'dosti' && group && (
          <div className="k-bar">
            <button className="k-back" onClick={() => setActiveK(null)}><ChevronLeft size={20} /> Khate</button>
            <button className="k-who" onClick={() => setSheet({ kind: 'groupinfo' })} aria-label="Group ki maloomat">
              <span className="who-av sm grp" style={{ '--c': group.color }}><Users size={17} />{group.pending?.length > 0 && <i className="kl-dot" />}</span>
              <span><b>{group.name}</b><small>{group.members.length} log{group.pending?.length ? ` · ${group.pending.length} darkhwast` : ''} · log dekho</small></span>
            </button>
          </div>
        )}
        {mode === 'dosti' && active && (
          <div className="k-bar">
            <button className="k-back" onClick={() => setActiveK(null)}><ChevronLeft size={20} /> Khate</button>
            <button className="k-who" onClick={() => setSheet({ kind: 'khatainfo' })} aria-label="Khate ki maloomat">
              <span className="who-av sm" style={{ '--c': active.color }}>{active.name[0]}</span>
              <span><b>{active.name}</b><small>{active.other.username ? '@' + active.other.username : 'Dosti khata'}</small></span>
            </button>
          </div>
        )}
        <AnimatePresence mode="wait">
          <motion.div key={mode + tab + (mode === 'dosti' ? (activeAny ? activeAny.id : 'list') : '')} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
            {mode === 'dosti' && group
              ? <GroupView k={group} rows={groupRows} me={me} newKeys={newKeys} onExpense={() => setSheet({ kind: 'gexpense' })} onPayment={(prefill) => setSheet({ kind: 'gpayment', prefill })}
                onOpen={(e) => setSheet({ kind: 'gdetail', entry: e })} onConfirm={confirm} />
              : mode === 'dosti' && !active
              ? <KhataList list={khataList} me={me} requests={sync.requests} busy={busy} onOpen={setActiveK} onAdd={() => setSheet({ kind: 'addfriend' })}
                onAccept={(id) => reqAct(id, 'accept')} onReject={(id) => reqAct(id, 'reject')} onCancel={(id) => reqAct(id, 'cancel')} />
              : (screens[tab] || screens.home)}
          </motion.div>
        </AnimatePresence>
      </main>

      {!(mode === 'dosti' && !active) && <nav className="tabbar" aria-label="Main">
        {tabs.map((t) => t.id === 'plus' ? (
          <motion.button key="plus" className="fab" whileTap={{ scale: 0.9, rotate: 90 }} onClick={() => { haptic(); setSheet({ kind: mode === 'mera' ? (mera.mine.accounts.some((a) => !a.archived) ? 'mchooser' : 'account-edit') : 'chooser' }); }} aria-label="Nayi entry">
            <Plus size={26} strokeWidth={2.4} />
          </motion.button>
        ) : (
          <button key={mode + t.id} className={'tab' + (tab === t.id || t.active ? ' on' : '')} aria-current={tab === t.id ? 'page' : undefined} onClick={() => (t.id === 'more' ? (haptic(), setSheet({ kind: 'more' })) : setTab(t.id))}>
            {(tab === t.id || t.active) && <motion.span layoutId="tab-dot" className="tab-dot" />}
            <span className="tab-ic"><t.icon size={22} />{t.badge > 0 && <motion.span className="badge" initial={{ scale: 0 }} animate={{ scale: 1 }}>{t.badge > 9 ? '9+' : t.badge}</motion.span>}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>}

      <Sheet open={!!s} onClose={() => (s?.batchIndex != null && batch ? setSheet({ kind: 'batch' }) : setSheet(null))} title={sheetTitle}>{sheetBody}</Sheet>

      <AnimatePresence>
        {toast && (
          <motion.div className="toast" role="status" initial={{ opacity: 0, y: 20, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }}>
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Chhota form: ek likhne ki jagah (username / naam)
function TextForm({ initial, label, hint, prefix, onSave, saveText = 'Save', allowEmpty }) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (ev) => {
    ev.preventDefault(); setErr(''); setBusy(true);
    try { await onSave(v.trim()); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <form className="form" onSubmit={submit}>
      <label className="field">
        <span className="field-label">{label}</span>
        <span className="text-in">{prefix && <b>{prefix}</b>}<input value={v} autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={40} onChange={(e) => setV(prefix ? e.target.value.toLowerCase().replace(/\s/g, '') : e.target.value)} /></span>
      </label>
      {err && <p className="err">{err}</p>}
      {hint && <p className="hint">{hint}</p>}
      <button className="btn primary" disabled={busy || (!allowEmpty && !v.trim()) || v.trim() === initial}>{saveText}</button>
    </form>
  );
}

// Group ka QR (link wala, 7 din)
function GroupQr({ id, name }) {
  const [img, setImg] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    (async () => {
      try {
        const r = await api(`/groups/${id}/link`, { method: 'POST' });
        const QR = (await import('qrcode')).default;
        setImg(await QR.toDataURL(r.url, { margin: 1, width: 560, color: { dark: '#0F3D33', light: '#FFFFFF' } }));
      } catch (e) { setErr(e.message); }
    })();
  }, [id]);
  return (
    <div className="qr-box">
      <div className="qr-card">{img ? <img src={img} alt="Group QR" /> : <span className="spinner" />}</div>
      <strong className="qr-name">{name}</strong>
      {err ? <p className="err">{err}</p> : <p className="hint">Saamne wala apni app mein <b>+ → QR scan karo</b> se scan kare. Admin manzoor karega to shamil ho jayega.</p>}
    </div>
  );
}
