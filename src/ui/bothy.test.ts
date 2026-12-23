import { describe, expect, it } from 'vitest';
import { bothyHref } from './bothy';

describe('back to the bothy', () => {
  it.each([
    ['ha.ggis.xyz', '/just-five-more-minutes/', '/'],
    ['abc123.ha-ggis-hub.pages.dev', '/just-five-more-minutes/', '/'],
    ['localhost', '/just-five-more-minutes/', '/'],
    ['127.0.0.1', '/just-five-more-minutes/index.html', '/'],
    ['localhost', '/', 'https://ha.ggis.xyz/'],
    ['localhost', '/index.html', 'https://ha.ggis.xyz/'],
    ['just-five-more-minutes.pages.dev', '/', 'https://ha.ggis.xyz/'],
    ['not-ha-ggis-hub.pages.dev', '/game/', 'https://ha.ggis.xyz/'],
    ['ha.ggis.xyz.example.com', '/game/', 'https://ha.ggis.xyz/'],
  ])('%s%s goes to %s', (hostname, pathname, href) => {
    expect(bothyHref(hostname, pathname)).toBe(href);
  });
});
