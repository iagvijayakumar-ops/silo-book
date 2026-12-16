import React, { useEffect, useState } from 'react';

export type AppRoute = '/' | '/editor' | '/login' | '/signup';

export function normalizeAppPath(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/editor') return '/editor';
  if (clean === '/login') return '/login';
  if (clean === '/signup') return '/signup';
  return '/';
}

const ROUTE_EVENT = 'silobook:navigate';

export function navigate(to: string, options?: { replace?: boolean }) {
  if (typeof window === 'undefined') return;
  const targetUrl = new URL(to, window.location.origin);
  const nextPath = `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`;
  const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;

  if (nextPath !== currentPath) {
    if (options?.replace) {
      window.history.replaceState({}, '', nextPath);
    } else {
      window.history.pushState({}, '', nextPath);
    }
  }

  window.dispatchEvent(new Event(ROUTE_EVENT));

  if (targetUrl.hash) {
    const id = targetUrl.hash.slice(1);
    window.requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  } else {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}

export function useAppRoute(): AppRoute {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? normalizeAppPath(window.location.pathname) : '/',
  );

  useEffect(() => {
    const sync = () => {
      setRoute(normalizeAppPath(window.location.pathname));
    };
    window.addEventListener('popstate', sync);
    window.addEventListener(ROUTE_EVENT, sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener(ROUTE_EVENT, sync);
    };
  }, []);

  return route;
}

interface AppLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  to: string;
}

export const AppLink: React.FC<AppLinkProps> = ({ to, onClick, children, ...rest }) => {
  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (onClick) onClick(e);
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      rest.target === '_blank'
    ) {
      return;
    }
    e.preventDefault();
    navigate(to);
  };

  return (
    <a href={to} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
};

const HERO_DRAFT_STORAGE_KEY = 'silobook_hero_draft_v1';

export function saveHeroDraftForEditor(text: string): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(HERO_DRAFT_STORAGE_KEY, text);
  } catch {
    // Ignore storage quota errors
  }
}

export function consumeHeroDraftForEditor(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = sessionStorage.getItem(HERO_DRAFT_STORAGE_KEY);
    if (val !== null) {
      sessionStorage.removeItem(HERO_DRAFT_STORAGE_KEY);
    }
    return val;
  } catch {
    return null;
  }
}
