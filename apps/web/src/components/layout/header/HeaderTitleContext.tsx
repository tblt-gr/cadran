import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

interface HeaderTitleState {
  path: string;
  title: string;
  subtitle?: ReactNode;
}

interface HeaderTitleContextValue {
  state: HeaderTitleState | null;
  setHeaderTitle: (path: string, title: string | null, subtitle?: ReactNode) => void;
}

const HeaderTitleContext = createContext<HeaderTitleContextValue>({
  state: null,
  setHeaderTitle: () => {},
});

export function HeaderTitleProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<HeaderTitleState | null>(null);
  const setHeaderTitle = useCallback((path: string, title: string | null, subtitle?: ReactNode) => {
    setState((current) => {
      if (title === null) return current !== null && current.path === path ? null : current;
      return current !== null &&
        current.path === path &&
        current.title === title &&
        current.subtitle === subtitle
        ? current
        : { path, title, subtitle };
    });
  }, []);
  const value = useMemo(() => ({ state, setHeaderTitle }), [state, setHeaderTitle]);
  return <HeaderTitleContext.Provider value={value}>{children}</HeaderTitleContext.Provider>;
}

/**
 * Published by a page so the shell header shows its own title for its own path. A subtitle that is
 * an element must be memoized: a new one on each render would publish again on each render.
 */
export function useHeaderTitle(path: string, title: string | null, subtitle?: ReactNode) {
  const { setHeaderTitle } = useContext(HeaderTitleContext);
  useEffect(() => {
    setHeaderTitle(path, title, subtitle);
    return () => setHeaderTitle(path, null);
  }, [path, title, subtitle, setHeaderTitle]);
}

/** Reads the title published for `path`, if any. */
export function useHeaderTitleValue(path: string): string | null {
  const { state } = useContext(HeaderTitleContext);
  return state !== null && state.path === path ? state.title : null;
}

export function useHeaderSubtitleValue(path: string): ReactNode {
  const { state } = useContext(HeaderTitleContext);
  return state?.path === path ? state.subtitle : undefined;
}
