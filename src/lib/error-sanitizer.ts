// Shared error message sanitization — replaces raw technical text with human wording.
// Use this everywhere "Failed to fetch" or raw error strings might leak to the UI.
// Raw text is preserved in a collapsible Details line for debugging.

export function sanitizeError(message: string | null | undefined): string {
  if (!message) return 'Not available';
  const m = message.trim();

  // Network/transport errors
  if (m.includes('Failed to fetch') || m.includes('fetch')) return 'Unable to reach the server';
  if (m.includes('TimeoutError') || m.includes('timed out')) return 'Connection timed out';
  if (m.includes('ECONNREFUSED')) return 'Connection refused';
  if (m.includes('ENOTFOUND')) return 'Host not found';
  if (m.includes('NS_ERROR_FAILURE')) return 'Network request failed';

  // Auth / permission
  if (m.includes('401') || m.includes('Unauthorized')) return 'Not authorized';
  if (m.includes('403') || m.includes('Forbidden')) return 'Access forbidden';
  if (m.includes('404')) return 'Resource not found';
  if (m.includes('500')) return 'Server error';
  if (m.includes('502') || m.includes('503') || m.includes('504')) return 'Service temporarily unavailable';

  // Generic fallbacks
  if (m === 'unknown' || m === 'Unknown') return 'Not available';
  if (m.includes('Last seen: unknown')) return m.replace('Last seen: unknown', 'Last seen: Not available');

  return m;
}

/** Returns a sanitized user-facing message plus the raw text for a Details line. */
export function errorWithDetails(message: string | null | undefined): { user: string; raw?: string } {
  if (!message) return { user: 'Not available' };
  const m = message.trim();
  const user = sanitizeError(m);
  // Only show raw text if it differs from the sanitized version
  if (user === m) return { user };
  return { user, raw: m };
}
