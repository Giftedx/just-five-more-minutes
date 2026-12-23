/** The way out. The bothy is the hub at ha.ggis.xyz, with a door to each game. */
import { el } from './dom';

const HUB = 'https://ha.ggis.xyz/';

/** On the hub, or a local copy mounted below its root, the bothy is just upstairs. */
export function bothyHref(hostname: string, pathname: string): string {
  if (hostname === 'ha.ggis.xyz' || hostname === 'ha-ggis-hub.pages.dev' || hostname.endsWith('.ha-ggis-hub.pages.dev')) return '/';
  const local = hostname === 'localhost' || hostname === '127.0.0.1';
  return local && pathname.lastIndexOf('/') > 0 ? '/' : HUB;
}

export function bothyLink(): HTMLAnchorElement {
  const a = el('a', 'quiet', 'Back to the bothy');
  a.href = bothyHref(location.hostname, location.pathname);
  return a;
}
