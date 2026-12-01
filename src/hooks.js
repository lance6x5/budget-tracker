import { useEffect, useState } from 'react';

/** Split "#/transactions?cat=x" into { path: "/transactions", query: URLSearchParams }. */
export function parseHash(hash) {
  const raw = String(hash || '').replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  return { path: path || '/', query: new URLSearchParams(qs) };
}

/** Current hash route (hash-based so refreshes never 404 on GitHub Pages). */
export function useHashRoute() {
  const read = () => parseHash(typeof location !== 'undefined' ? location.hash : '');
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onHash = () => {
      setRoute(read());
      window.scrollTo?.(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return route;
}

export function navigate(path) {
  if (location.hash !== `#${path}`) location.hash = path;
}
