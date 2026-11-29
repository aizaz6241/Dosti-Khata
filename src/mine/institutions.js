import { t_ } from '../i18n.js';
// Pakistan ke banks, wallets, crypto / forex: naya account banate waqt chunne ke liye.
// Banks aur microfinance: SBP ki "Scheduled Banks" fehrist (June 2026). Wallets: SBP licensed EMIs aur banks ki apps.
// Crypto / forex: Pakistan mein aam istemal hone wale (PVARA NOC sirf Binance aur HTX ko, Dec 2025). Logo nahi: rangeen nishan.

const B = (code, name, color, group, extra = {}) => ({ code, name, color, group, kind: 'bank', currency: 'PKR', ...extra });
export const BANKS = [
  // Sarkari
  B('NBP', t_("National Bank of Pakistan"), '#0B6E4F', t_("Sarkari banks")),
  B('BOP', t_("The Bank of Punjab"), '#E87722', t_("Sarkari banks")),
  B('BOK', t_("The Bank of Khyber"), '#00703C', t_("Sarkari banks")),
  B('Sindh Bank', t_("Sindh Bank Limited"), '#0D5AA7', t_("Sarkari banks")),
  B('FWBL', t_("First Women Bank Ltd."), '#C2185B', t_("Sarkari banks")),
  B('ZTBL', t_("Zarai Taraqiati Bank Limited"), '#2E7D32', t_("Sarkari banks")),
  B('PPCBL', t_("The Punjab Provincial Cooperative Bank"), '#5D4037', t_("Sarkari banks")),
  // Private
  B('HBL', t_("Habib Bank Limited"), '#007A4D', t_("Private banks")),
  B('UBL', t_("United Bank Limited"), '#0055A5', t_("Private banks")),
  B('MCB', t_("MCB Bank Limited"), '#00843D', t_("Private banks")),
  B('ABL', t_("Allied Bank Limited"), '#00539B', t_("Private banks")),
  B('Alfalah', t_("Bank Alfalah Limited"), '#E31B23', t_("Private banks")),
  B('Al Habib', t_("Bank AL Habib Limited"), '#B8202F', t_("Private banks")),
  B('Askari', t_("Askari Bank Limited"), '#0E4D92', t_("Private banks")),
  B('Faysal', t_("Faysal Bank Limited"), '#1B8A3C', t_("Private banks")),
  B('HabibMetro', t_("Habib Metropolitan Bank"), '#008C45', t_("Private banks")),
  B('JS Bank', t_("JS Bank Limited"), '#1F2A6B', t_("Private banks")),
  B('Soneri', t_("Soneri Bank Limited"), '#C49A1A', t_("Private banks")),
  B('SCB', t_("Standard Chartered Bank (Pakistan)"), '#0072AA', t_("Private banks")),
  B('Samba', t_("Samba Bank Limited"), '#00577D', t_("Private banks")),
  B('BML', t_("Bank Makramah Limited (purana Summit Bank)"), '#7A1F5C', t_("Private banks")),
  // Islami
  B('Meezan', t_("Meezan Bank Limited"), '#6D1F7A', t_("Islami banks")),
  B('BankIslami', t_("BankIslami Pakistan Limited"), '#00843D', t_("Islami banks")),
  B('DIB', t_("Dubai Islamic Bank Pakistan"), '#004B87', t_("Islami banks")),
  B('Al Baraka', t_("Al Baraka Bank (Pakistan) Ltd."), '#8C6D1F', t_("Islami banks")),
  B('MCB Islamic', t_("MCB Islamic Bank Ltd."), '#00843D', t_("Islami banks")),
  // Digital
  B('Easypaisa Bank', t_("Easypaisa Digital Bank"), '#1BB55C', t_("Digital banks")),
  B('Mashreq', t_("Mashreq Bank Pakistan (digital)"), '#F26522', t_("Digital banks")),
  B('Raqami', t_("Raqami Islamic Digital Bank"), '#0E7C86', t_("Digital banks")),
  // Bahar ke banks
  B('Citi', t_("Citibank Pakistan"), '#056DAE', t_("Foreign banks")),
  B('ICBC', t_("Industrial & Commercial Bank of China"), '#C7000B', t_("Foreign banks")),
  B('BOC', t_("Bank of China"), '#B70C1C', t_("Foreign banks")),
  B('Deutsche', t_("Deutsche Bank AG"), '#0018A8', t_("Foreign banks")),
];

const W = (code, name, color, group) => ({ code, name, color, group, kind: 'wallet', currency: 'PKR' });
export const WALLETS = [
  W('JazzCash', t_("Mobilink Microfinance Bank"), '#E2231A', t_("Mobile wallets")),
  W('Easypaisa', t_("Easypaisa Digital Bank"), '#1BB55C', t_("Mobile wallets")),
  W('SadaPay', t_("SadaPay (SBP licensed EMI)"), '#FF6F61', t_("Mobile wallets")),
  W('NayaPay', t_("NayaPay (SBP licensed EMI)"), '#F05A28', t_("Mobile wallets")),
  W('UPaisa', t_("U Microfinance Bank"), '#8E24AA', t_("Mobile wallets")),
  W('Zindigi', t_("JS Bank ki digital app"), '#6C2BD9', t_("Mobile wallets")),
  W('Konnect', t_("Konnect by HBL"), '#007A4D', t_("Mobile wallets")),
  W('Finja', t_("Finja (SBP licensed EMI)"), '#00A6A6', t_("Mobile wallets")),
  W('Keenu', t_("Keenu wallet (EMI)"), '#2C3E91', t_("Mobile wallets")),
  W('Digitt+', t_("Digitt+ wallet (EMI)"), '#1565C0', t_("Mobile wallets")),
  W('OPay', t_("OPay wallet (EMI)"), '#1DCF9F', t_("Mobile wallets")),
  W('Khushhali', t_("Khushhali Bank (microfinance)"), '#E85D24', t_("Microfinance banks")),
  W('NRSP', t_("NRSP Microfinance Bank"), '#2E7D32', t_("Microfinance banks")),
  W('HBL MfB', t_("HBL Microfinance Bank"), '#007A4D', t_("Microfinance banks")),
  W('ABHI', t_("ABHI Microfinance Bank (purana FINCA)"), '#F9A825', t_("Microfinance banks")),
  W('Apna', t_("Apna Microfinance Bank"), '#1E88E5', t_("Microfinance banks")),
  W('ASA', t_("ASA Microfinance Bank"), '#00897B', t_("Microfinance banks")),
  W('Halan', t_("Halan Microfinance Bank (purana Advans)"), '#5E35B1', t_("Microfinance banks")),
  W('LOLC', t_("LOLC Microfinance Bank"), '#C62828', t_("Microfinance banks")),
  W('Sindh MfB', t_("Sindh Microfinance Bank"), '#0D5AA7', t_("Microfinance banks")),
];

const X = (code, name, color, group, currency, badge) => ({ code, name, color, group, kind: 'crypto', currency, badge });
export const CRYPTO = [
  X('Binance', t_("Crypto exchange (USDT)"), '#F0B90B', t_("Crypto exchanges"), 'USDT', t_("PVARA NOC")),
  X('HTX', t_("Crypto exchange (USDT)"), '#2A5ADA', t_("Crypto exchanges"), 'USDT', t_("PVARA NOC")),
  X('Bybit', t_("Crypto exchange (USDT)"), '#F7A600', t_("Crypto exchanges"), 'USDT'),
  X('OKX', t_("Crypto exchange (USDT)"), '#111111', t_("Crypto exchanges"), 'USDT'),
  X('Bitget', t_("Crypto exchange (USDT)"), '#00C2C2', t_("Crypto exchanges"), 'USDT'),
  X('KuCoin', t_("Crypto exchange (USDT)"), '#23AF91', t_("Crypto exchanges"), 'USDT'),
  X('MEXC', t_("Crypto exchange (USDT)"), '#2E55E6', t_("Crypto exchanges"), 'USDT'),
  X('Trust Wallet', t_("Apna crypto wallet"), '#3375BB', t_("Apne wallets"), 'USDT'),
  X('MetaMask', t_("Apna crypto wallet"), '#E2761B', t_("Apne wallets"), 'USDT'),
  X('Exness', t_("Forex broker (dollar)"), '#F5C400', t_("Forex brokers"), 'USD'),
  X('XM', t_("Forex broker (dollar)"), '#D7252A', t_("Forex brokers"), 'USD'),
  X('IC Markets', t_("Forex broker (dollar)"), '#1E3A8A', t_("Forex brokers"), 'USD'),
  X('Octa', t_("Forex broker (dollar)"), '#3E5BF2', t_("Forex brokers"), 'USD'),
  X('FBS', t_("Forex broker (dollar)"), '#1E9E4A', t_("Forex brokers"), 'USD'),
  X('Payoneer', t_("Freelance payments (dollar)"), '#FF4800', t_("Dollar accounts"), 'USD'),
  X('Wise', t_("Dollar / pound account"), '#9FE870', t_("Dollar accounts"), 'USD'),
];

export const CASHES = [
  { code: 'Cash', name: t_("Jeb / batwa"), color: '#15925C', group: t_("Cash"), kind: 'cash', currency: 'PKR' },
  { code: 'Ghar ka cash', name: t_("Ghar mein rakha hua"), color: '#2E7D32', group: t_("Cash"), kind: 'cash', currency: 'PKR' },
  { code: 'Dollar cash', name: t_("Haath mein dollar"), color: '#1565C0', group: t_("Cash"), kind: 'cash', currency: 'USD' },
  { code: 'Dirham cash', name: t_("Haath mein dirham"), color: '#0B6E4F', group: t_("Cash"), kind: 'cash', currency: 'AED' },
];

export const OTHERS = [
  { code: 'National Savings', name: t_("Qaumi Bachat (CDNS)"), color: '#0B6E4F', group: t_("Bachat / invest"), kind: 'other', currency: 'PKR' },
  { code: 'Mutual fund', name: t_("Mutual fund / NIT"), color: '#6D3FE0', group: t_("Bachat / invest"), kind: 'other', currency: 'PKR' },
  { code: 'Shares (PSX)', name: t_("Stock broker account"), color: '#1E3A8A', group: t_("Bachat / invest"), kind: 'other', currency: 'PKR' },
  { code: 'Committee', name: t_("BC / committee"), color: '#C2410C', group: t_("Bachat / invest"), kind: 'other', currency: 'PKR' },
  { code: 'Gold', name: t_("Sona (rupay mein qeemat)"), color: '#C49A1A', group: t_("Bachat / invest"), kind: 'other', currency: 'PKR' },
];

export const BY_KIND = { cash: CASHES, bank: BANKS, wallet: WALLETS, crypto: CRYPTO, other: OTHERS };
const ALL = [...CASHES, ...BANKS, ...WALLETS, ...CRYPTO, ...OTHERS];
// Account ke naam se us ka nishan (rang + chhota naam)
export const instOf = (name) => { const n = String(name || '').toLowerCase(); return ALL.find((i) => n === i.code.toLowerCase() || n.startsWith(i.code.toLowerCase() + ' ')) || null; };
export const initials = (code) => {
  const c = String(code);
  if (/^[A-Z0-9+]{2,4}$/.test(c)) return c; // NBP, HBL, OKX: poora
  const w = c.replace(/[^A-Za-z0-9+ ]/g, ' ').trim().split(/\s+/);
  return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase();
};
// Account ka naam: "HBL", "Meezan Bank", "JazzCash"
export const accName = (i) => (i.kind === 'bank' && !/^[A-Z]{2,5}$/.test(i.code) && !/bank/i.test(i.code) ? t_("{0} Bank", i.code) : i.code);

// Pehli dafa: ye accounts khud ban jate hain (0 raqam). Na chahiye ho to home se "−" daba kar hata do.
export const STARTERS = [
  { key: 'cash', name: 'Cash', kind: 'cash', currency: 'PKR' },
  { key: 'bank', name: 'Bank', kind: 'bank', currency: 'PKR' },
  { key: 'jazzcash', name: 'JazzCash', kind: 'wallet', currency: 'PKR' },
  { key: 'easypaisa', name: 'Easypaisa', kind: 'wallet', currency: 'PKR' },
  { key: 'sadapay', name: 'SadaPay', kind: 'wallet', currency: 'PKR' },
  { key: 'binance', name: 'Binance', kind: 'crypto', currency: 'USDT' },
];
