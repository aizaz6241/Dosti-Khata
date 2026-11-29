// Pakistan ke banks, wallets, crypto / forex: naya account banate waqt chunne ke liye.
// Banks aur microfinance: SBP ki "Scheduled Banks" fehrist (June 2026). Wallets: SBP licensed EMIs aur banks ki apps.
// Crypto / forex: Pakistan mein aam istemal hone wale (PVARA NOC sirf Binance aur HTX ko, Dec 2025). Logo nahi: rangeen nishan.

const B = (code, name, color, group, extra = {}) => ({ code, name, color, group, kind: 'bank', currency: 'PKR', ...extra });
export const BANKS = [
  // Sarkari
  B('NBP', 'National Bank of Pakistan', '#0B6E4F', 'Sarkari banks'),
  B('BOP', 'The Bank of Punjab', '#E87722', 'Sarkari banks'),
  B('BOK', 'The Bank of Khyber', '#00703C', 'Sarkari banks'),
  B('Sindh Bank', 'Sindh Bank Limited', '#0D5AA7', 'Sarkari banks'),
  B('FWBL', 'First Women Bank Ltd.', '#C2185B', 'Sarkari banks'),
  B('ZTBL', 'Zarai Taraqiati Bank Limited', '#2E7D32', 'Sarkari banks'),
  B('PPCBL', 'The Punjab Provincial Cooperative Bank', '#5D4037', 'Sarkari banks'),
  // Private
  B('HBL', 'Habib Bank Limited', '#007A4D', 'Private banks'),
  B('UBL', 'United Bank Limited', '#0055A5', 'Private banks'),
  B('MCB', 'MCB Bank Limited', '#00843D', 'Private banks'),
  B('ABL', 'Allied Bank Limited', '#00539B', 'Private banks'),
  B('Alfalah', 'Bank Alfalah Limited', '#E31B23', 'Private banks'),
  B('Al Habib', 'Bank AL Habib Limited', '#B8202F', 'Private banks'),
  B('Askari', 'Askari Bank Limited', '#0E4D92', 'Private banks'),
  B('Faysal', 'Faysal Bank Limited', '#1B8A3C', 'Private banks'),
  B('HabibMetro', 'Habib Metropolitan Bank', '#008C45', 'Private banks'),
  B('JS Bank', 'JS Bank Limited', '#1F2A6B', 'Private banks'),
  B('Soneri', 'Soneri Bank Limited', '#C49A1A', 'Private banks'),
  B('SCB', 'Standard Chartered Bank (Pakistan)', '#0072AA', 'Private banks'),
  B('Samba', 'Samba Bank Limited', '#00577D', 'Private banks'),
  B('BML', 'Bank Makramah Limited (purana Summit Bank)', '#7A1F5C', 'Private banks'),
  // Islami
  B('Meezan', 'Meezan Bank Limited', '#6D1F7A', 'Islami banks'),
  B('BankIslami', 'BankIslami Pakistan Limited', '#00843D', 'Islami banks'),
  B('DIB', 'Dubai Islamic Bank Pakistan', '#004B87', 'Islami banks'),
  B('Al Baraka', 'Al Baraka Bank (Pakistan) Ltd.', '#8C6D1F', 'Islami banks'),
  B('MCB Islamic', 'MCB Islamic Bank Ltd.', '#00843D', 'Islami banks'),
  // Digital
  B('Easypaisa Bank', 'Easypaisa Digital Bank', '#1BB55C', 'Digital banks'),
  B('Mashreq', 'Mashreq Bank Pakistan (digital)', '#F26522', 'Digital banks'),
  B('Raqami', 'Raqami Islamic Digital Bank', '#0E7C86', 'Digital banks'),
  // Bahar ke banks
  B('Citi', 'Citibank Pakistan', '#056DAE', 'Foreign banks'),
  B('ICBC', 'Industrial & Commercial Bank of China', '#C7000B', 'Foreign banks'),
  B('BOC', 'Bank of China', '#B70C1C', 'Foreign banks'),
  B('Deutsche', 'Deutsche Bank AG', '#0018A8', 'Foreign banks'),
];

const W = (code, name, color, group) => ({ code, name, color, group, kind: 'wallet', currency: 'PKR' });
export const WALLETS = [
  W('JazzCash', 'Mobilink Microfinance Bank', '#E2231A', 'Mobile wallets'),
  W('Easypaisa', 'Easypaisa Digital Bank', '#1BB55C', 'Mobile wallets'),
  W('SadaPay', 'SadaPay (SBP licensed EMI)', '#FF6F61', 'Mobile wallets'),
  W('NayaPay', 'NayaPay (SBP licensed EMI)', '#F05A28', 'Mobile wallets'),
  W('UPaisa', 'U Microfinance Bank', '#8E24AA', 'Mobile wallets'),
  W('Zindigi', 'JS Bank ki digital app', '#6C2BD9', 'Mobile wallets'),
  W('Konnect', 'Konnect by HBL', '#007A4D', 'Mobile wallets'),
  W('Finja', 'Finja (SBP licensed EMI)', '#00A6A6', 'Mobile wallets'),
  W('Keenu', 'Keenu wallet (EMI)', '#2C3E91', 'Mobile wallets'),
  W('Digitt+', 'Digitt+ wallet (EMI)', '#1565C0', 'Mobile wallets'),
  W('OPay', 'OPay wallet (EMI)', '#1DCF9F', 'Mobile wallets'),
  W('Khushhali', 'Khushhali Bank (microfinance)', '#E85D24', 'Microfinance banks'),
  W('NRSP', 'NRSP Microfinance Bank', '#2E7D32', 'Microfinance banks'),
  W('HBL MfB', 'HBL Microfinance Bank', '#007A4D', 'Microfinance banks'),
  W('ABHI', 'ABHI Microfinance Bank (purana FINCA)', '#F9A825', 'Microfinance banks'),
  W('Apna', 'Apna Microfinance Bank', '#1E88E5', 'Microfinance banks'),
  W('ASA', 'ASA Microfinance Bank', '#00897B', 'Microfinance banks'),
  W('Halan', 'Halan Microfinance Bank (purana Advans)', '#5E35B1', 'Microfinance banks'),
  W('LOLC', 'LOLC Microfinance Bank', '#C62828', 'Microfinance banks'),
  W('Sindh MfB', 'Sindh Microfinance Bank', '#0D5AA7', 'Microfinance banks'),
];

const X = (code, name, color, group, currency, badge) => ({ code, name, color, group, kind: 'crypto', currency, badge });
export const CRYPTO = [
  X('Binance', 'Crypto exchange (USDT)', '#F0B90B', 'Crypto exchanges', 'USDT', 'PVARA NOC'),
  X('HTX', 'Crypto exchange (USDT)', '#2A5ADA', 'Crypto exchanges', 'USDT', 'PVARA NOC'),
  X('Bybit', 'Crypto exchange (USDT)', '#F7A600', 'Crypto exchanges', 'USDT'),
  X('OKX', 'Crypto exchange (USDT)', '#111111', 'Crypto exchanges', 'USDT'),
  X('Bitget', 'Crypto exchange (USDT)', '#00C2C2', 'Crypto exchanges', 'USDT'),
  X('KuCoin', 'Crypto exchange (USDT)', '#23AF91', 'Crypto exchanges', 'USDT'),
  X('MEXC', 'Crypto exchange (USDT)', '#2E55E6', 'Crypto exchanges', 'USDT'),
  X('Trust Wallet', 'Apna crypto wallet', '#3375BB', 'Apne wallets', 'USDT'),
  X('MetaMask', 'Apna crypto wallet', '#E2761B', 'Apne wallets', 'USDT'),
  X('Exness', 'Forex broker (dollar)', '#F5C400', 'Forex brokers', 'USD'),
  X('XM', 'Forex broker (dollar)', '#D7252A', 'Forex brokers', 'USD'),
  X('IC Markets', 'Forex broker (dollar)', '#1E3A8A', 'Forex brokers', 'USD'),
  X('Octa', 'Forex broker (dollar)', '#3E5BF2', 'Forex brokers', 'USD'),
  X('FBS', 'Forex broker (dollar)', '#1E9E4A', 'Forex brokers', 'USD'),
  X('Payoneer', 'Freelance payments (dollar)', '#FF4800', 'Dollar accounts', 'USD'),
  X('Wise', 'Dollar / pound account', '#9FE870', 'Dollar accounts', 'USD'),
];

export const CASHES = [
  { code: 'Cash', name: 'Jeb / batwa', color: '#15925C', group: 'Cash', kind: 'cash', currency: 'PKR' },
  { code: 'Ghar ka cash', name: 'Ghar mein rakha hua', color: '#2E7D32', group: 'Cash', kind: 'cash', currency: 'PKR' },
  { code: 'Dollar cash', name: 'Haath mein dollar', color: '#1565C0', group: 'Cash', kind: 'cash', currency: 'USD' },
  { code: 'Dirham cash', name: 'Haath mein dirham', color: '#0B6E4F', group: 'Cash', kind: 'cash', currency: 'AED' },
];

export const OTHERS = [
  { code: 'National Savings', name: 'Qaumi Bachat (CDNS)', color: '#0B6E4F', group: 'Bachat / invest', kind: 'other', currency: 'PKR' },
  { code: 'Mutual fund', name: 'Mutual fund / NIT', color: '#6D3FE0', group: 'Bachat / invest', kind: 'other', currency: 'PKR' },
  { code: 'Shares (PSX)', name: 'Stock broker account', color: '#1E3A8A', group: 'Bachat / invest', kind: 'other', currency: 'PKR' },
  { code: 'Committee', name: 'BC / committee', color: '#C2410C', group: 'Bachat / invest', kind: 'other', currency: 'PKR' },
  { code: 'Gold', name: 'Sona (rupay mein qeemat)', color: '#C49A1A', group: 'Bachat / invest', kind: 'other', currency: 'PKR' },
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
export const accName = (i) => (i.kind === 'bank' && !/^[A-Z]{2,5}$/.test(i.code) && !/bank/i.test(i.code) ? `${i.code} Bank` : i.code);

// Pehli dafa: ye accounts khud ban jate hain (0 raqam). Na chahiye ho to home se "−" daba kar hata do.
export const STARTERS = [
  { key: 'cash', name: 'Cash', kind: 'cash', currency: 'PKR' },
  { key: 'bank', name: 'Bank', kind: 'bank', currency: 'PKR' },
  { key: 'jazzcash', name: 'JazzCash', kind: 'wallet', currency: 'PKR' },
  { key: 'easypaisa', name: 'Easypaisa', kind: 'wallet', currency: 'PKR' },
  { key: 'sadapay', name: 'SadaPay', kind: 'wallet', currency: 'PKR' },
  { key: 'binance', name: 'Binance', kind: 'crypto', currency: 'USDT' },
];
