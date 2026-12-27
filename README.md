# ULTRON — personal voice AI assistant

Next.js + TypeScript web app. Voice (ElevenLabs), brain (Gemini), YouTube Data API,
Google Calendar, long-term memory, aur phone ke home screen par ek PWA jaisa app.

Ye project Tech Shutter ke "Build Your Ultron" guide (Reel 35) ke 8 steps ko
phone-only workflow ke liye banaya gaya hai.

## Kya kya chahiye (sab free tier me)

| Cheez | Kahan se |
| --- | --- |
| Gemini key | https://aistudio.google.com → Get API key |
| ElevenLabs key + Voice ID | https://elevenlabs.io → Voice Library |
| Google OAuth client | https://console.cloud.google.com |
| Hosting | https://vercel.com |

## Env vars

`.env.example` ko `.env.local` bana ke bharo:

```
GEMINI_KEY=...
GEMINI_MODEL=gemini-3.8-flash     # agar 404 aaye to apni key ka model naam daalo
ELEVENLABS_KEY=...
VOICE_ID=...
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=https://<your-app>.vercel.app/api/google/callback
```

Model ka naam check karne ke liye (browser me kholo, `KEY` badlo):

```
https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000&key=KEY
```

## Google Cloud setup (ek baar)

1. New project banao.
2. **YouTube Data API v3** aur **Google Calendar API** enable karo.
3. OAuth consent screen → External → apna email test user me add karo.
4. Credentials → OAuth client ID → Web application.
5. Authorized redirect URI me daalo: `https://<your-app>.vercel.app/api/google/callback`
   (local test ke liye `http://localhost:3000/api/google/callback` bhi add kar sakte ho).

## Local par chalana (optional)

```bash
npm install
cp .env.example .env.local   # values bharo
npm run dev                  # http://localhost:3000
```

Phone se mic chalane ke liye HTTPS chahiye — isliye Vercel par deploy karna best hai.

## Vercel par deploy

1. GitHub par naya repo banao, ye saari files push karo (`.env.local` push mat karo).
2. Vercel → Add New → Project → repo import karo.
3. Environment Variables me upar wali saari keys daalo.
4. Deploy → link phone me kholo → browser menu → **Add to Home Screen**.

## Kaise use karega

- **Mic button** dabao → bolo → jawab aayega (voice + text).
- **Hey Ultron ON** → background me wake word sunta rahega (Android Chrome par best chalta hai).
- **Connect Google** → Calendar aur YouTube tools on ho jaate hain.
- **Memory** → jo facts yaad rakhe hain wo dikhte hain, hata bhi sakte ho.

## Tools jo Ultron ke paas hain

- `remember_fact` — long-term memory me fact save
- `calendar_list_events` — aane wale events
- `calendar_create_event` — meeting/reminder banana
- `youtube_channel_stats` — subscribers, views, videos
- `youtube_latest_comments` — latest comments
- `stock_quote` — price + 5-day move (sirf information, financial advice nahi)

## Kya kahan save hota hai

- Chat history aur memory: browser ke `localStorage` me (per device).
  Serverless par file/DB nahi likha jaata kyunki Vercel ka filesystem read-only hai.
  Cross-device memory chahiye to Vercel KV / Upstash Redis jodo.
- Google token: httpOnly cookie me (180 din tak refresh token).

## Known limits

- Wake word Web Speech API par chalta hai: Android Chrome par theek, iPhone Safari par
  continuous listening bharosemand nahi — wahan push-to-talk use karo.
- ElevenLabs free tier ki monthly character limit hai.
- Yahoo stock endpoint unofficial hai, kabhi block kar sakta hai — tab tool error
  message dega, app nahi tootegi.
