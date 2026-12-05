import { NAV_ITEMS, type NavPageId } from '../types/sentinel.ts';

/**
 * Resolves a browser URL pathname to a valid SentinelAI NavPageId.
 * Falls back to 'overview' for root ('/') or unknown paths so browser refresh always recovers cleanly.
 */
export function resolvePageFromPath(pathname: string): NavPageId {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (normalized === '/' || normalized === '/overview') {
    return 'overview';
  }
  const byPath = NAV_ITEMS.find((item) => item.path.toLowerCase() === normalized);
  if (byPath) return byPath.id;

  const byId = NAV_ITEMS.find((item) => `/${item.id}` === normalized);
  return byId ? byId.id : 'overview';
}

export function getPathForPage(pageId: NavPageId): string {
  const found = NAV_ITEMS.find((item) => item.id === pageId);
  return found?.path ?? '/overview';
}
