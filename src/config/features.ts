/**
 * Feature switches. Frozen features keep their code and tests, they are just hidden from the UI.
 */
export const FEATURES = {
  /** Short hero video (VideoStudio). Frozen for now – not in use. */
  video: false,
  /**
   * The 🌐 English / עברית switch for everyone (account menu / footer). Off = only the owner and local development
   * see it. The first-start language follows the device region either way.
   */
  english: true,
} as const;
