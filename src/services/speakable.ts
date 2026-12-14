/** Text for TTS: no emoji, no stage quotes that some engines read aloud. */
export function speakableText(text: string): string {
  return text
    .replace(/\p{Extended_Pictographic}|️|‍/gu, '')
    .replace(/["״]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
