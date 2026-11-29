// Mera Hisaab ke labels aur icons
import { t_ } from '../i18n.js';
import {
  Utensils, ShoppingBasket, Coffee, House, Receipt, Car, Fuel, Shirt, Pill, Scissors, HeartHandshake, GraduationCap,
  MonitorSmartphone, Gift, Plane, CircleDot, Briefcase, Laptop, Store, RotateCcw, Wallet, Landmark, Smartphone, Bitcoin,
  PiggyBank, ArrowLeftRight, HandCoins, Undo2, ArrowDownLeft, ArrowUpRight, SlidersHorizontal, Users,
  Tag, Gamepad2, Dumbbell, Baby, PawPrint, Wifi, Wrench, BookOpen, Music, Heart, Sparkles, Cigarette, Zap, Droplets, Bike, Gem, Camera, Dog,
} from 'lucide-react';

export const EXPENSE = [
  { id: 'khana', label: t_("Khana"), icon: Utensils },
  { id: 'sauda', label: t_("Sauda / sabzi"), icon: ShoppingBasket },
  { id: 'chai', label: t_("Chai"), icon: Coffee },
  { id: 'ghar', label: t_("Ghar / kiraya"), icon: House },
  { id: 'bill', label: t_("Bills"), icon: Receipt },
  { id: 'safar', label: t_("Safar"), icon: Car },
  { id: 'petrol', label: t_("Petrol"), icon: Fuel },
  { id: 'kapray', label: t_("Kapray"), icon: Shirt },
  { id: 'dawai', label: t_("Sehat / dawai"), icon: Pill },
  { id: 'salon', label: t_("Baal / salon"), icon: Scissors },
  { id: 'family', label: t_("Ghar walon ko"), icon: HeartHandshake },
  { id: 'taleem', label: t_("Taleem"), icon: GraduationCap },
  { id: 'online', label: t_("Online / apps"), icon: MonitorSmartphone },
  { id: 'tohfa', label: t_("Tohfa"), icon: Gift },
  { id: 'sair', label: t_("Ghoomna"), icon: Plane },
  { id: 'other', label: t_("Kuch aur"), icon: CircleDot },
];
export const INCOME = [
  { id: 'salary', label: t_("Tankhwah"), icon: Briefcase },
  { id: 'freelance', label: t_("Freelance"), icon: Laptop },
  { id: 'business', label: t_("Karobar"), icon: Store },
  { id: 'tohfa_in', label: t_("Tohfa mila"), icon: Gift },
  { id: 'refund', label: t_("Wapsi / refund"), icon: RotateCcw },
  { id: 'other_in', label: t_("Kuch aur"), icon: CircleDot },
];
export const KINDS = [
  { id: 'cash', label: t_("Cash"), icon: Wallet },
  { id: 'bank', label: t_("Bank"), icon: Landmark },
  { id: 'wallet', label: t_("Mobile wallet"), icon: Smartphone },
  { id: 'crypto', label: t_("Crypto"), icon: Bitcoin },
  { id: 'other', label: t_("Kuch aur"), icon: PiggyBank },
];
// Jaldi account banane ke liye
export const PRESETS = [
  { name: t_("Cash"), kind: 'cash', currency: 'PKR' },
  { name: t_("Bank"), kind: 'bank', currency: 'PKR' },
  { name: 'JazzCash', kind: 'wallet', currency: 'PKR' },
  { name: t_("Easypaisa"), kind: 'wallet', currency: 'PKR' },
  { name: 'SadaPay', kind: 'wallet', currency: 'PKR' },
  { name: 'NayaPay', kind: 'wallet', currency: 'PKR' },
  { name: t_("Binance"), kind: 'crypto', currency: 'USDT' },
];
export const CURRENCIES = ['PKR', 'USDT', 'USD', 'AED', 'SAR', 'GBP', 'EUR'];

export const TYPES = {
  expense: { label: t_("Kharcha"), icon: ArrowUpRight, sign: -1 },
  income: { label: t_("Aamdani"), icon: ArrowDownLeft, sign: 1 },
  transfer: { label: t_("Transfer"), icon: ArrowLeftRight, sign: 0 },
  lend: { label: t_("Qarz diya"), icon: HandCoins, sign: -1 },
  borrow: { label: t_("Qarz liya"), icon: HandCoins, sign: 1 },
  got_back: { label: t_("Wapas mila"), icon: Undo2, sign: 1 },
  paid_back: { label: t_("Wapas diya"), icon: Undo2, sign: -1 },
  adjust: { label: t_("Balance theek kiya"), icon: SlidersHorizontal, sign: 1 },
  khata_out: { label: t_("Dosti khata"), icon: Users, sign: -1 },
  khata_in: { label: t_("Dosti khata"), icon: Users, sign: 1 },
};

// Apni banai hui categories (prefs mein save hoti hain)
export const CUSTOM_ICONS = { Tag, Gamepad2, Dumbbell, Baby, PawPrint, Wifi, Wrench, BookOpen, Music, Heart, Sparkles, Cigarette, Zap, Droplets, Bike, Gem, Camera, Dog, Gift, Plane, Coffee, Car, Laptop, Store };
let CUSTOM = [];
export const setCustomCats = (list) => { CUSTOM = (list || []).map((c) => ({ ...c, icon: CUSTOM_ICONS[c.icon] || Tag, iconName: c.icon, custom: true })); };
export const catList = (kind) => {
  const base = kind === 'income' ? INCOME : EXPENSE;
  const mine = CUSTOM.filter((c) => c.kind === kind);
  return [...base.slice(0, -1), ...mine, base.at(-1)]; // "Kuch aur" aakhir mein
};
export const catInfo = (id, kind = 'expense') => {
  const base = kind === 'income' ? INCOME : EXPENSE;
  return base.find((c) => c.id === id) || CUSTOM.find((c) => c.id === id) || base.at(-1);
};

export const catMeta = (t) => {
  if (t.type === 'expense') return catInfo(t.category, 'expense');
  if (t.type === 'income') return catInfo(t.category, 'income');
  return { id: t.type, ...TYPES[t.type] };
};
export const kindMeta = (k) => KINDS.find((x) => x.id === k) || KINDS.at(-1);

export const money = (n, cur = 'PKR') => {
  const v = Number(n) || 0;
  const s = Math.abs(v) >= 1000 || Number.isInteger(v) ? Math.round(v).toLocaleString('en-PK') : v.toLocaleString('en-PK', { maximumFractionDigits: 2 });
  const neg = v < 0 && s !== '0' ? '-' : '';
  const a = neg ? s.replace('-', '') : s;
  return cur === 'PKR' ? t_("{0}Rs {1}", neg, a) : `${neg}${a} ${cur}`;
};
export const moneyExact = (n, cur = 'PKR') => {
  const s = (Number(n) || 0).toLocaleString('en-PK', { maximumFractionDigits: 2 });
  return cur === 'PKR' ? t_("Rs {0}", s) : `${s} ${cur}`;
};
