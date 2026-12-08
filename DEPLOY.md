# 🌐 פרסום מעבדת גיבורי-העל – חשבונות Google + אישור בטלגרם

איך זה עובד:
- כל אחד נכנס עם **חשבון Google** שלו, ולכל משתמש יש **גיבורים וספרים משלו**, שמורים בענן (Supabase) – מכל מחשב או טלפון.
- משתמש חדש **נכנס מיד**. אתם מקבלים **הודעת טלגרם** שמשתמש חדש הצטרף (שם + מייל). אם צריך לחסום מישהו – בדף הניהול ← משתמשים.
- אתם (ה-`ADMIN_EMAIL`) מאושרים אוטומטית.
- מפתח ה-Gemini וכל הסודות נשמרים **רק בשרת** (`api/lab.ts`), אף פעם לא בדפדפן.

ההגדרה לוקחת בערך 20 דקות, פעם אחת.

> 🔓 **מצב פתוח זמני:** כל עוד Supabase לא מוגדר ב-Vercel (אין `SUPABASE_SERVICE_ROLE_KEY` / `VITE_SUPABASE_URL`),
> האתר **חי לכולם בלי התחברות** – כל מי שנכנס משתמש ב-AI על חשבונכם, עם מגבלה של 20 ציורים ליום
> (`MAX_IMAGES_PER_DAY_OPEN`) ו-30 בקשות לדקה למבקר. ברגע שמגדירים את Supabase ועושים Redeploy – האתר נסגר
> אוטומטית למשתמשים מאושרים בלבד. **הגדירו תקרת תקציב ב-Google (שלב 5) לפני שמשתפים את הקישור.**

---

## שלב 1 – Supabase (מסד נתונים + התחברות)
1. נרשמים ב-[supabase.com](https://supabase.com) (אפשר עם GitHub) → **New project**.
   שם: `superlab`, סיסמה למסד (שמרו אותה), אזור: **Frankfurt (eu-central-1)**.
2. כשהפרויקט מוכן: **SQL Editor → New query** → מדביקים את כל התוכן של הקובץ [`supabase/schema.sql`](supabase/schema.sql) → **Run**.
3. **Project Settings → API** – מעתיקים לצד:
   - **Project URL** (נראה כמו `https://abcd.supabase.co`)
   - **anon public** key
   - **service_role** key ⚠️ סודי – רק ל-Vercel, אף פעם לא בצ'אט או בקוד.

## שלב 2 – התחברות עם Google
1. [console.cloud.google.com](https://console.cloud.google.com) → בוחרים את הפרויקט שלכם (אותו של Gemini זה בסדר).
2. **APIs & Services → OAuth consent screen**: סוג **External**, שם האפליקציה "מעבדת גיבורי-העל", מייל תמיכה = המייל שלכם → שמירה.
   (אפשר להשאיר במצב Testing ולהוסיף את המיילים של המשתמשים ב-Test users, או ללחוץ **Publish app**.)
3. **Credentials → Create credentials → OAuth client ID** → סוג **Web application**:
   - **Authorized JavaScript origins**: `https://superlab-app.com`
   - **Authorized redirect URIs**: `https://<Project URL שלכם>/auth/v1/callback`
     (למשל `https://abcd.supabase.co/auth/v1/callback`)
   → **Create** → מעתיקים **Client ID** ו-**Client secret**.
4. חזרה ל-Supabase → **Authentication → Sign In / Providers → Google** → מפעילים, מדביקים Client ID + Secret → **Save**.
5. Supabase → **Authentication → URL Configuration**:
   - **Site URL**: `https://superlab-app.com`
   - **Redirect URLs** → Add: `https://superlab-app.com/**` וגם `http://localhost:5173/**`

## שלב 3 – בוט טלגרם להתראות
1. בטלגרם מחפשים **@BotFather** → `/newbot` → שם (למשל "Superlab Gatekeeper") ושם משתמש שמסתיים ב-`bot`.
   מקבלים **token** (נראה כמו `123456:ABC...`) – סודי.
2. מחפשים את הבוט החדש שלכם ולוחצים **Start** (בלי זה הוא לא יכול לשלוח לכם הודעות).
3. מחפשים **@userinfobot** → Start → הוא עונה עם ה-**Id** שלכם (מספר) – זה ה-`TELEGRAM_CHAT_ID`.

### 💰 ערוץ קניות עם צליל משלו (לא חובה)
בוט לא יכול לבחור צליל להודעה – טלגרם משמיע את הצליל שקבעתם **לצ'אט**. לכן הקניות נשלחות לצ'אט משלהן:
1. טלגרם → ערוץ חדש (New Channel), פרטי, למשל "💰 קניות סופרלאב".
2. בערוץ: מנהלים → הוספת מנהל → הבוט שלכם (עם הרשאת פרסום הודעות).
3. ה-Id של הערוץ: מפרסמים בו הודעה כלשהי ומעבירים (Forward) אותה ל-**@userinfobot** – הוא עונה עם Id שמתחיל ב-`-100…`.
   זה ה-`TELEGRAM_SALES_CHAT_ID` ב-Vercel (ואז Redeploy).
4. הצליל: שולחים לעצמכם (Saved Messages) את הקובץ `store/Calculate.mp3` (או כל צליל קצר עד 5 שניות / 300KB) →
   לחיצה ארוכה עליו → **שמירה להתראות** (Save for Notifications). ואז בערוץ: ⋮ → התראות → צליל → Calculate.

## שלב 4 – משתני סביבה ב-Vercel
Vercel → הפרויקט → **Settings → Environment Variables**. **מוחקים** את `FAMILY_CODE` (כבר לא צריך) ומוסיפים:

| שם | ערך |
|---|---|
| `VITE_AI_PROVIDER` | `proxy` |
| `VITE_SUPABASE_URL` | ה-Project URL |
| `VITE_SUPABASE_ANON_KEY` | ה-anon public key (ציבורי מטבעו – מוגן ע"י הרשאות המסד) |
| `SUPABASE_SERVICE_ROLE_KEY` | ה-service_role key ⚠️ |
| `GEMINI_API_KEY` | מפתח Gemini ⚠️ (בלי `VITE_`!) |
| `TELEGRAM_BOT_TOKEN` | ה-token מ-BotFather ⚠️ |
| `TELEGRAM_CHAT_ID` | ה-Id מ-userinfobot |
| `TELEGRAM_SALES_CHAT_ID` | (לא חובה) ה-Id של ערוץ הקניות – ראו "💰 ערוץ קניות עם צליל משלו" למטה |
| `APPROVE_SECRET` | מחרוזת אקראית ארוכה (ראו למטה) ⚠️ |
| `ADMIN_EMAIL` | כתובת ה-Gmail שלכם (מאושרת אוטומטית) |
| `VITE_GEMINI_TEXT_MODEL` | `gemini-3.5-flash-lite` |
| `VITE_GEMINI_TEXT_FALLBACK_MODEL` | `gemini-3.8-flash` |
| `VITE_GEMINI_IMAGE_MODEL` | `gemini-3.1-flash-image` |
| `VITE_GEMINI_TTS_MODEL` | `gemini-3.8-flash-lite-tts` |
| `MAX_IMAGES_PER_DAY` / `MAX_REQUESTS_PER_MINUTE` | לא חובה (ברירת מחדל 40 / 30) |
| `MAX_IMAGES_PER_DAY_OPEN` | לא חובה – מגבלת ציורים ליום במצב הפתוח (ברירת מחדל 20) |

ליצירת `APPROVE_SECRET` – מריצים ב-PowerShell ומעתיקים את התוצאה:
```powershell
-join ((1..48) | ForEach-Object { [char](Get-Random -InputObject (48..57 + 65..90 + 97..122)) })
```

> ⛔ סודות (⚠️) לעולם לא מתחילים ב-`VITE_` – הבנייה ב-Vercel **נעצרת בכוונה** אם זה קורה.

אחרי השמירה: **Deployments → … → Redeploy**.

## שלב 4ב – קניית קרדיטים ב-Google Play (גרסה 4 של האפליקציה)
בלי השלב הזה כפתור "🛒 לקנות קרדיטים" פשוט לא מופיע (והשרת מחזיר 503 לקנייה).
1. **Play Console → מונטיזציה → מוצרים → מוצרים מתוך האפליקציה** – יוצרים ארבעה מוצרים, מזהים **בדיוק** כך:
   `credits_5` (₪4.90), `credits_12` (₪9.90), `credits_25` (₪17.90), `credits_50` (₪29.90) – ומפעילים אותם.
   (המזהים והכמויות נעולים בקוד: `src/data/creditPacks.ts` ו-`CREDIT_PACKS` ב-`api/lab.ts` – בדיקה מוודאת שהם זהים.)
2. **Google Cloud Console** (אותו פרויקט של Play) → IAM → Service Accounts → **Create** (שם לדוגמה `play-billing`) →
   Keys → Add key → **JSON** – נשמר קובץ. ⚠️ לא להכניס אותו לריפו.
3. מפעילים בפרויקט את **Google Play Android Developer API**.
4. **Play Console → משתמשים והרשאות → הזמנת משתמשים** – כתובת ה-service account, הרשאות לאפליקציה:
   "צפייה בנתונים פיננסיים" + "ניהול הזמנות ומינויים".
5. ב-PowerShell הופכים את קובץ ה-JSON ל-base64 ומעתיקים:
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\key.json")) | Set-Clipboard
   ```
6. Vercel → Environment Variables: `GOOGLE_PLAY_SERVICE_ACCOUNT` = התוצאה ⚠️ (לא חובה: `PLAY_PACKAGE_NAME`,
   ברירת מחדל `com.magen86.superlab`) → Redeploy.
7. **Play Console → הגדרות → בדיקת רישיונות** – מוסיפים את המייל שלכם: קניות שלכם יהיו קניות בדיקה (לא מחויבות),
   מסומנות 🧪 בטלגרם ובלשונית "🛒 קניות" בדף הניהול.

השרת מאמת כל קנייה מול Google, מוסיף את הקרדיטים פעם אחת בלבד (טבלת `purchases`, token ייחודי), ואז
מאשר (acknowledge) ו"צורך" (consume) אותה – קנייה שלא אושרה תוך 3 ימים מוחזרת אוטומטית ע"י Google.

## שלב 5 – תקרת תקציב ב-Google (מומלץ מאוד)
[console.cloud.google.com](https://console.cloud.google.com) → **Billing → Budgets & alerts → Create budget** – למשל 5$ לחודש עם התראות.

## שלב 6 – בדיקה
1. נכנסים ל-https://superlab-app.com → **התחברות עם Google** עם ה-`ADMIN_EMAIL` → נכנסים ישר.
2. מישהו אחר מתחבר → נכנס ישר למעבדה → אתם מקבלים הודעת טלגרם "משתמש חדש נכנס".
3. משתמש חסום רואה "הכניסה סגורה"; מחזירים אותו בדף הניהול ← משתמשים ← ✅ לאשר.

## 🛡️ דף הניהול
מתחברים עם ה-`ADMIN_EMAIL` → בכותרת מופיע כפתור המגן 🛡️ (רק אצלכם). שם:
- **סקירה** – משתמשים, פעילים, יצירות, ציורי AI היום, וגרף של 14 יום.
- **משתמשים** – לאשר / לחסום, ולראות את הגיבורים, הספרים ודפי הצביעה של כל אחד, ואת הפעילות שלו.
- **פעילות** – יומן של כל מה שקורה (כניסות, יצירות, שימוש ב-AI).
- **תוכן** – להוסיף חיות, כוחות, לבוש, נשקים ורעיונות לאופי, או להסתיר קיימים.
- **הגדרות** – להפעיל/לכבות סיפורים, דפי צביעה והקראה; מגבלת ציורים ליום לכל משתמש; מחיר בקרדיטים לכל ציור
  ומתנת ההצטרפות; הודעה לכל המשתמשים.
- **🪙 קרדיטים** – כל ציור AI עולה קרדיט (גיבור = 1, ספר = 1 לכל עמוד; דפי צביעה, טקסט והקראה בחינם).
  משתמש חדש מקבל 14 במתנה (2 גיבורים + 2 דפי צביעה + 2 ספרים של 5 עמודים). בלשונית "משתמשים" ← משתמש ← "קרדיטים"
  מוסיפים / מורידים / קובעים יתרה – גם לעצמכם. הניכוי נעשה רק בשרת, וציור שנכשל מחזיר את הקרדיט.
  ילד שנגמרו לו הקרדיטים לוחץ "🙋 לבקש עוד קרדיטים" → אתם מקבלים טלגרם עם כפתורים +5 / +14 / +30 (כל כפתור עובד פעם אחת).

כל פעולה נבדקת שוב בשרת – גם אם מישהו ינסה לפתוח את הדף בלי להיות המנהל, השרת יחזיר "admins only".
אם מוסיפים את הטבלאות במסד מחדש – מריצים שוב את `supabase/schema.sql` (בטוח להריץ כמה פעמים).

## איך זה מוגן
- **הנתונים**: כל טבלה במסד מוגנת (Row Level Security) – משתמש רואה וכותב רק את השורות שלו, ורק אחרי אישור. אף אחד לא יכול לאשר את עצמו.
- **כפתור האישור**: חתום (HMAC עם `APPROVE_SECRET`) – אי אפשר לזייף קישור אישור.
- **AI**: רק משתמשים מאושרים, רק המודלים של האפליקציה, מגבלה לדקה ומגבלת ציורים יומית.
- **סודות**: רק בשרת. המפתח לא חוזר בשום תשובה.

## פיתוח מקומי
בלי `VITE_SUPABASE_URL` ב-`.env.local` אין מסך התחברות – האפליקציה נפתחת ישר (כמו קודם), עם `VITE_GEMINI_API_KEY` המקומי.
כדי לנסות את כל המערכת מקומית: מוסיפים ל-`.env.local` את משתני Supabase / Telegram / `APPROVE_SECRET` ו-`VITE_AI_PROVIDER=proxy` –
`npm run dev` מריץ גם את השרת (`/api/lab`).
