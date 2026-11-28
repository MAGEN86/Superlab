/**
 * Free AI connection check (no generation, no cost): validates the API key and the configured
 * model names by listing the models the key can use. Never prints the key.
 *
 *   npm run check:ai
 */

const env = process.env;
const ok = (msg) => console.log(`  ✅ ${msg}`);
const bad = (msg) => console.log(`  ❌ ${msg}`);
const info = (msg) => console.log(`  ℹ️  ${msg}`);

async function checkGemini() {
  console.log('\n🔷 Google Gemini');
  const key = env.VITE_GEMINI_API_KEY?.trim();
  if (!key) return info('אין מפתח (VITE_GEMINI_API_KEY ריק) – מדלג');

  const models = [];
  let pageToken = '';
  do {
    const url = `https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000${pageToken ? `&pageToken=${pageToken}` : ''}`;
    const res = await fetch(url, { headers: { 'x-goog-api-key': key } });
    if (!res.ok) {
      const body = await res.text();
      return bad(`המפתח נדחה (HTTP ${res.status}): ${body.slice(0, 160)}`);
    }
    const data = await res.json();
    models.push(...(data.models ?? []));
    pageToken = data.nextPageToken ?? '';
  } while (pageToken);
  ok(`המפתח תקין – ${models.length} מודלים זמינים`);

  const byName = new Map(models.map((m) => [m.name.replace(/^models\//, ''), m.supportedGenerationMethods ?? []]));
  const wanted = [
    ['טקסט', env.VITE_GEMINI_TEXT_MODEL, 'generateContent', /^gemini-.*flash(?!.*(image|tts|live|audio))/],
    ['טקסט (גיבוי)', env.VITE_GEMINI_TEXT_FALLBACK_MODEL, 'generateContent', /^gemini-.*flash-lite(?!.*image)/],
    ['תמונות', env.VITE_GEMINI_IMAGE_MODEL, null, /^(imagen-|gemini-.*image)/],
    ['סרטון', env.VITE_GEMINI_VIDEO_MODEL, 'predictLongRunning', /^veo-/],
    ['קול הקראה', env.VITE_GEMINI_TTS_MODEL, 'generateContent', /tts/],
  ];
  for (const [label, model, method, pattern] of wanted) {
    if (!model) {
      info(`${label}: כבוי (ריק) – האפליקציה תשתמש בגרסת ההדגמה`);
      continue;
    }
    const methods = byName.get(model);
    if (methods && (!method || methods.includes(method))) ok(`${label}: ${model}`);
    else {
      bad(`${label}: המודל "${model}" לא זמין למפתח הזה`);
      const options = [...byName.keys()].filter((n) => pattern.test(n)).slice(0, 8);
      info(options.length ? `אפשרויות זמינות: ${options.join(', ')}` : 'לא נמצאו מודלים מתאימים (ייתכן שנדרש חיוב/Billing)');
    }
  }
}

async function checkOpenAI() {
  console.log('\n🟢 OpenAI');
  const key = env.VITE_OPENAI_API_KEY?.trim();
  if (!key) return info('אין מפתח (VITE_OPENAI_API_KEY ריק) – מדלג');
  const res = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${key}` } });
  if (!res.ok) return bad(`המפתח נדחה (HTTP ${res.status})`);
  const ids = new Set(((await res.json()).data ?? []).map((m) => m.id));
  ok(`המפתח תקין – ${ids.size} מודלים זמינים`);
  for (const [label, model] of [
    ['טקסט', env.VITE_OPENAI_TEXT_MODEL],
    ['תמונות', env.VITE_OPENAI_IMAGE_MODEL],
  ]) {
    if (!model) continue;
    if (ids.has(model)) ok(`${label}: ${model}`);
    else bad(`${label}: המודל "${model}" לא זמין למפתח הזה`);
  }
}

console.log(`🧪 בדיקת חיבור AI (ספק נבחר: ${env.VITE_AI_PROVIDER || 'אוטומטי'})`);
await checkGemini();
await checkOpenAI();
console.log('');
