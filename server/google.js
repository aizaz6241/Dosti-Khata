// Google se login: phone par Google "credential" (ID token) deta hai, server Google se tasdeeq karta hai.
// Client ID public cheez hai (secret nahi), is liye yahan default rakhna theek hai.
import { OAuth2Client } from 'google-auth-library';

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '581619174885-kpj7f8g3ui4knu2e5cvs92mdmb5oqe5g.apps.googleusercontent.com';

export function createGoogle({ prod }) {
  // Sirf local test ke liye: GOOGLE_FAKE=1 ho to credential = base64url JSON {sub,email,name}
  if (!prod && process.env.GOOGLE_FAKE) {
    return {
      clientId: CLIENT_ID,
      async verify(credential) {
        try {
          const p = JSON.parse(Buffer.from(String(credential), 'base64url').toString('utf8'));
          if (!p.sub || !p.email) throw new Error('x');
          return { sub: String(p.sub), email: String(p.email), name: String(p.name || '') };
        } catch { throw Object.assign(new Error('Google login nahi hua. Dobara koshish karo.'), { status: 401 }); }
      },
    };
  }
  const client = new OAuth2Client(CLIENT_ID);
  return {
    clientId: CLIENT_ID,
    async verify(credential) {
      if (typeof credential !== 'string' || credential.length < 20 || credential.length > 5000) {
        throw Object.assign(new Error('Google login nahi hua. Dobara koshish karo.'), { status: 400 });
      }
      let p;
      try {
        const t = await client.verifyIdToken({ idToken: credential, audience: CLIENT_ID });
        p = t.getPayload();
      } catch {
        throw Object.assign(new Error('Google login nahi hua. Dobara koshish karo.'), { status: 401 });
      }
      if (!p?.sub || !p.email || p.email_verified === false) {
        throw Object.assign(new Error('Is Google account ki email tasdeeq shuda nahi.'), { status: 401 });
      }
      return { sub: String(p.sub), email: String(p.email).toLowerCase(), name: String(p.name || p.given_name || '').slice(0, 40) };
    },
  };
}
