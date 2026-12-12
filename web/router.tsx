import React, { useEffect, useState } from 'react';

export function getPath(): string {
  return window.location.pathname + window.location.search;
}

export function navigate(to: string, replace = false): void {
  if (to === getPath()) return;
  if (replace) window.history.replaceState({}, '', to);
  else window.history.pushState({}, '', to);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'auto' });
}

export function useRoute(): string {
  const [path, setPath] = useState(getPath);
  useEffect(() => {
    const mapHash = () => {
      const hash = window.location.hash;
      if (hash.startsWith('#market?listing=')) {
        const id = hash.split('=')[1];
        if (/^\d+$/.test(id || '')) navigate(`/listing/${id}`, true);
      } else if (hash.startsWith('#desk')) {
        const search = hash.includes('?') ? '?' + hash.split('?')[1] : '';
        navigate(`/trades${search}`, true);
      } else if (hash === '#home') navigate('/', true);
      else if (hash === '#values') navigate('/values', true);
      else if (hash === '#changes') navigate('/changes', true);
      else if (hash === '#calc') navigate('/calculator', true);
      else if (hash === '#trades') navigate('/trades-board', true);
      else if (hash === '#middleman') navigate('/middleman', true);
    };
    mapHash();
    const onPop = () => setPath(getPath());
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', mapHash);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('hashchange', mapHash);
    };
  }, []);
  return path;
}

interface LinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  to: string;
}

export function Link({ to, onClick, children, ...rest }: LinkProps) {
  return (
    <a
      href={to}
      onClick={event => {
        onClick?.(event);
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        navigate(to);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
