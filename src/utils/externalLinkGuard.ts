export const EXTERNAL_LINK_SHARE_FEE_BDT = 120;
export const EXTERNAL_LINK_SHARE_COINS = 1;
export const EXTERNAL_LINK_SHARE_STARS = 120;

const COMMON_EXTERNAL_TLDS = new Set([
  'com',
  'net',
  'org',
  'io',
  'co',
  'me',
  'tv',
  'xyz',
  'info',
  'biz',
  'app',
  'dev',
  'gg',
  'ly',
  'be',
  'bd',
  'in',
  'uk',
  'us',
  'online',
  'store',
  'shop',
  'site',
  'tech',
  'news',
  'live',
  'link',
  'ai',
  'edu',
  'gov',
]);

function normalizeHost(rawUrl: string): string {
  try {
    const withProto = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const parsed = new URL(withProto);
    return parsed.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

function isInternalPlatformHost(host: string): boolean {
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === 'juktora.com' ||
    host.endsWith('.juktora.com')
  ) {
    return true;
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    const currentHost = window.location.hostname.toLowerCase().replace(/^www\./, '');
    if (host === currentHost) {
      return true;
    }
  }
  if (host.endsWith('.run.app') && host.includes('jtujeafk7sm6x66revlbcq')) {
    return true;
  }
  return false;
}

/**
 * Extracts external website URLs from any text (posts, captions, shares, comments, product URLs, or messages).
 * Excludes email addresses, @mentions, internal /api/... paths, and the Juktora host itself.
 */
export function extractExternalUrls(text?: string | null): string[] {
  if (!text || typeof text !== 'string') return [];
  const trimmed = text.trim();
  if (!trimmed || trimmed.startsWith('enc1:') || trimmed.startsWith('e2ee1:')) {
    return [];
  }

  const found = new Set<string>();

  // 1. Explicit http:// or https:// or www. links
  const explicitRegex = /(?:https?:\/\/|www\.)[^\s<>"')]+/gi;
  let match: RegExpExecArray | null;
  while ((match = explicitRegex.exec(trimmed)) !== null) {
    const raw = match[0].replace(/[.,!?;:]+$/, '');
    const startIdx = match.index;
    if (startIdx > 0 && trimmed[startIdx - 1] === '@') continue;
    const host = normalizeHost(raw);
    if (host && !isInternalPlatformHost(host)) {
      found.add(raw);
    }
  }

  // 2. Bare domain links (e.g. youtube.com/watch?v=..., facebook.com/..., example.com)
  const bareDomainRegex =
    /(?:^|[\s(])((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,12})(?:\/[^\s<>"')]*)?)/gi;
  while ((match = bareDomainRegex.exec(trimmed)) !== null) {
    const candidate = (match[1] || '').replace(/[.,!?;:]+$/, '');
    const tld = (match[2] || '').toLowerCase();
    if (!candidate || !COMMON_EXTERNAL_TLDS.has(tld)) continue;

    // Make sure this isn't an email address like user@gmail.com
    const fullMatchStart = match.index + match[0].indexOf(candidate);
    if (fullMatchStart > 0 && (trimmed[fullMatchStart - 1] === '@' || trimmed[fullMatchStart - 1] === '/')) {
      continue;
    }

    const host = normalizeHost(candidate);
    if (host && !isInternalPlatformHost(host)) {
      // Avoid duplicate if https://version was already added
      const alreadyCovered = Array.from(found).some((existing) =>
        existing.toLowerCase().includes(candidate.toLowerCase())
      );
      if (!alreadyCovered) {
        found.add(candidate);
      }
    }
  }

  return Array.from(found);
}

export function hasExternalWebsiteLink(...texts: Array<string | undefined | null>): boolean {
  for (const t of texts) {
    if (extractExternalUrls(t).length > 0) return true;
  }
  return false;
}
