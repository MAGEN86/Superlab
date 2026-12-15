/**
 * 🎙️ Gemini TTS voices the owner can pick on the admin page (api/lab.ts TTS_VOICES – a test keeps them equal).
 * `he` = how the voice sounds (Google's words, in Hebrew), `male` = a lower voice (to find an owl professor fast).
 */
export const TTS_VOICES = [
  { id: 'Zephyr', he: 'בהיר', male: false },
  { id: 'Puck', he: 'עליז', male: true },
  { id: 'Charon', he: 'מסביר', male: true },
  { id: 'Kore', he: 'תקיף', male: false },
  { id: 'Fenrir', he: 'נלהב', male: true },
  { id: 'Leda', he: 'צעיר', male: false },
  { id: 'Orus', he: 'תקיף', male: true },
  { id: 'Aoede', he: 'קליל', male: false },
  { id: 'Callirrhoe', he: 'רגוע', male: false },
  { id: 'Autonoe', he: 'בהיר', male: false },
  { id: 'Enceladus', he: 'נושם', male: true },
  { id: 'Iapetus', he: 'צלול', male: true },
  { id: 'Umbriel', he: 'רגוע', male: true },
  { id: 'Algieba', he: 'חלק', male: true },
  { id: 'Despina', he: 'חלק', male: false },
  { id: 'Erinome', he: 'צלול', male: false },
  { id: 'Algenib', he: 'צרוד', male: true },
  { id: 'Rasalgethi', he: 'מסביר', male: true },
  { id: 'Laomedeia', he: 'עליז', male: false },
  { id: 'Achernar', he: 'רך', male: false },
  { id: 'Alnilam', he: 'תקיף', male: true },
  { id: 'Schedar', he: 'מאוזן', male: true },
  { id: 'Gacrux', he: 'בוגר', male: false },
  { id: 'Pulcherrima', he: 'נמרץ', male: false },
  { id: 'Achird', he: 'חברותי', male: true },
  { id: 'Zubenelgenubi', he: 'יומיומי', male: true },
  { id: 'Vindemiatrix', he: 'עדין', male: false },
  { id: 'Sadachbia', he: 'תוסס', male: true },
  { id: 'Sadaltager', he: 'חכם', male: true },
  { id: 'Sulafat', he: 'חם', male: false },
] as const;

/** The books' voice (chosen by ear) and פרופסור ינשופי's (a wise, lower voice) – until the owner picks others. */
export const DEFAULT_VOICES = { story: 'Erinome', questions: 'Sadaltager' } as const;
