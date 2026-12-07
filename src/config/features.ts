/**
 * Feature switches. Frozen features keep their code and tests, they are just hidden from the UI.
 */
export const FEATURES = {
  /** Short hero video (VideoStudio). Frozen for now – not in use. */
  video: false,
  /**
   * The 🌐 English / עברית switch for everyone. Off until every screen is translated: until then only the owner
   * (and local development) sees it.
   */
  english: false,
} as const;
