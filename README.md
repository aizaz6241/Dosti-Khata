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
- Dosti khata aur Bazario payout abhi sirf Aizaz-Abdullah ke liye; naye log sirf "Mera Hisaab" chalate hain
- Local test: `GOOGLE_FAKE=1` (sirf bina MONGODB_URI)

## Chalana
```
npm install
npm run build
npm start
```
Development: `npm start` aur doosre terminal mein `npm run dev`.
