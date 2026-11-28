# 🌐 פרסום מעבדת גיבורי-העל לאוויר (Vercel)

האתר מתפרסם ב-**Vercel** (חינם). מפתח ה-AI נשמר **רק בשרת** (`api/gemini.ts`) ולעולם לא מגיע לדפדפן.
ציורי AI והקראה נפתחים רק עם **קוד משפחה**; מי שאין לו קוד – מקבל מצב הדגמה בחינם.

## 1. מה צריך פעם אחת
1. חשבון ב-[vercel.com](https://vercel.com) – נרשמים עם **Continue with GitHub**.
2. **Add New → Project** → בוחרים את המאגר `Superlab` → **Import**.
   Vercel מזהה לבד שזה פרויקט Vite (הכול כבר מוגדר ב-`vercel.json`).

## 2. משתני סביבה (Settings → Environment Variables)
| שם | ערך | הסבר |
|---|---|---|
| `VITE_AI_PROVIDER` | `proxy` | האתר משתמש בשרת הבטוח |
| `GEMINI_API_KEY` | המפתח שלכם | **בלי** `VITE_` בהתחלה! רק השרת רואה אותו |
| `FAMILY_CODE` | קוד שתבחרו (למשל משפט קצר) | מה שהילדים/ההורים מקלידים בהגדרות |
| `VITE_GEMINI_TEXT_MODEL` | `gemini-3.5-flash-lite` | |
| `VITE_GEMINI_TEXT_FALLBACK_MODEL` | `gemini-3.8-flash` | |
| `VITE_GEMINI_IMAGE_MODEL` | `gemini-3.1-flash-image` | ריק = בלי ציורי AI (חינם) |
| `VITE_GEMINI_TTS_MODEL` | `gemini-3.8-flash-lite-tts` | קול ההקראה |
| `VITE_GEMINI_VIDEO_MODEL` | *(ריק)* | הווידאו מוקפא |
| `MAX_IMAGES_PER_DAY` | `40` (לא חובה) | מגבלת ציורים ליום |
| `MAX_REQUESTS_PER_MINUTE` | `30` (לא חובה) | מגבלת בקשות לדקה לכל מבקר |

> ⛔ **אף פעם לא** `VITE_GEMINI_API_KEY` ב-Vercel – כל מה שמתחיל ב-`VITE_` נחשף לדפדפן.
> הבנייה ב-Vercel **נעצרת בכוונה** אם מפתח כזה מוגדר.

אחרי שמירת המשתנים: **Deployments → Redeploy**.

## 3. תקרת תקציב ב-Google (חובה, ליתר ביטחון)
המגבלות בשרת הן "בערך" (כל עותק של השרת סופר לעצמו). הבלם האמיתי:
1. [console.cloud.google.com](https://console.cloud.google.com) → **Billing → Budgets & alerts → Create budget**.
2. סכום חודשי (למשל 5$) + התראות במייל ב-50% / 90% / 100%.
3. רצוי גם ב-AI Studio / Google Cloud: הגבלת quota יומית למודל התמונות.

## 4. שימוש באתר
1. נכנסים לכתובת שקיבלתם מ-Vercel (למשל `superlab.vercel.app`).
2. ⚙️ **הגדרות הורים → 🔑 קוד משפחה** → מקלידים את הקוד → **שמירה** → "✅ הקוד נכון!".
   הקוד נשמר רק במכשיר הזה. בכל מכשיר חדש מקלידים פעם אחת.
3. כל `git push` ל-`main` מעדכן את האתר אוטומטית.

## 5. לבדוק מקומית לפני פרסום (לא חובה)
ב-`.env.local` מוסיפים `FAMILY_CODE=...` ומריצים:
```
VITE_AI_PROVIDER=proxy npm run dev
```
`npm run dev` מריץ גם את השרת הבטוח ב-`/api/gemini` (המפתח נלקח מ-`GEMINI_API_KEY`, או מקומית מ-`VITE_GEMINI_API_KEY`).

## מה השרת חוסם
- בלי קוד משפחה נכון → 401 (האפליקציה עוברת למצב הדגמה).
- רק המודלים של האפליקציה, ורק `generateContent` (בלי וידאו).
- רק השדות שהאפליקציה שולחת, עד 5MB, עד 55 שניות.
- יותר מדי בקשות לדקה / ציורים ליום → 429.
- המפתח לעולם לא חוזר בתשובה.
