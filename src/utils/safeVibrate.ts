// Safe navigator.vibrate wrapper that respects browser User Activation policy.
// Prevents "Blocked call to navigator.vibrate because user hasn't tapped on the frame"
// console errors during background order sync or initial render.

export function safeVibrate(pattern: VibratePattern): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    const ua = (
      navigator as Navigator & {
        userActivation?: { hasBeenActive?: boolean; isActive?: boolean };
      }
    ).userActivation;
    if (!ua || (!ua.hasBeenActive && !ua.isActive)) {
      return;
    }
    navigator.vibrate(pattern);
  } catch {
    // ignore unsupported or blocked vibration environments
  }
}
