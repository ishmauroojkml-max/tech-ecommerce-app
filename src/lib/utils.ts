export const currency = (value: number) =>
  '$' + value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const isValidEmail = (value: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export const isValidHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

export const toPositiveNumber = (value: string): number | null => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

export const toNonNegativeInteger = (value: string): number | null => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
};

const rawMessagePatterns: [RegExp, string][] = [
  [/invalid login credentials/i, 'Incorrect email or password. Please try again.'],
  [/email not confirmed/i, 'Please confirm your email address before signing in.'],
  [/user already registered/i, 'An account with this email already exists. Try signing in instead.'],
  [/password.*at least|password.*weak|6 characters/i, 'Passwords must be at least 6 characters.'],
  [/rate limit|too many/i, 'Too many attempts. Please wait a moment and try again.'],
  [/insufficient stock/i, 'Sorry, there is not enough stock left for one of these items.'],
  [/product unavailable/i, 'One of the items in your order is no longer available.'],
  [/admin access required/i, 'This action requires an admin account.'],
  [/not authenticated/i, 'Please sign in to continue.'],
  [/order cannot be cancelled/i, 'This order can no longer be cancelled.'],
  [/row-level security|permission denied|42501/i, 'You do not have permission to do that.'],
  [/failed to fetch|network|fetch failed/i, 'Connection problem. Check your internet and try again.'],
  [/JWT|token|signature/i, 'Your session has expired. Please sign in again.'],
];

export const friendlyError = (err: unknown, fallback: string): string => {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw) return fallback;
  for (const [pattern, friendly] of rawMessagePatterns) {
    if (pattern.test(raw)) return friendly;
  }
  // Known app-level validation messages are safe to show as-is; anything
  // longer is likely a raw database/stack message, so show the fallback.
  if (raw.length <= 140 && !/^[0-9A-Z]{5}0{2,}|\bexception\b|\bstack\b| syntax |column |relation |function public\./i.test(raw)) {
    return raw;
  }
  return fallback;
};

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

export const categories = [
  'Smartphones',
  'Laptops',
  'Audio',
  'Smartwatches',
  'Cameras',
  'Gaming',
  'Accessories',
  'Tablets',
];
