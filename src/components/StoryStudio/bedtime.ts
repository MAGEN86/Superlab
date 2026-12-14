/** 🌙 Bedtime book timing (StoryBook). A breath after a page lands before it is read, and after it is read before the page turns. */
export const BEDTIME_BEFORE_READ_MS = 700;
export const BEDTIME_AFTER_READ_MS = 1800;

/** Bedtime without a voice (read-aloud off / no voice / it failed): time to look at a page, by its length. */
export function bedtimeQuietMs(text: string): number {
  return Math.min(18000, Math.max(5000, text.length * 65));
}
