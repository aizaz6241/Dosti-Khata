# Dosti Khata

Aizaz aur Abdullah ka saanjha hisaab. React + Vite (PWA) frontend, Express + MongoDB backend.

## Env vars
- `MONGODB_URI`: MongoDB connection string (na ho to local `data/entries.json` use hota hai)
- `APP_PIN`: app kholne ka PIN
- `APP_SECRET`: koi bhi lamba random text
- `PERSON_A`, `PERSON_B`: naam (default Aizaz, Abdullah)
- `GOOGLE_CLIENT_ID`: Google login ka Client ID (na ho to code wala default)

## Login
- Google se login (ek Google = ek account), ya bina login (baad mein Google jod lo)
- Purane accounts (Aizaz, Abdullah) "Purana account (naam + PIN)" se, phir Settings se Google jodo
- App lock PIN sirf phone par hota hai (server par nahi)
- Har dost ka alag khata (khatas collection). Dost jodo: QR scan (5 min ka code), @username request, ya WhatsApp link (7 din)
- Purana Aizaz-Abdullah khata = `k_legacy`; jin entries par khataId nahi woh isi ka hissa
- Group khata (type group): admin, 50 log tak, doston ko dawat, link/QR (admin manzoori), sirf-naam wale (ghost) jinhein link bhej kar asli banda jagah le leta hai. Hisaab jodi-wise (jis ka karz usi ko), koi seedha hisaab nahi. Group tab hi chhoro / nikalo jab hisaab barabar ho
- Nickname sirf apne liye. AI aur Bazario payout abhi sirf Aizaz-Abdullah
- Local test: `GOOGLE_FAKE=1` (sirf bina MONGODB_URI)

## Chalana
```
npm install
npm run build
npm start
```
Development: `npm start` aur doosre terminal mein `npm run dev`.
