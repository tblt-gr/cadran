import { getFoundationStatus } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from 'react';
import { AppShell } from '@/components/layout/app-shell/AppShell';
import { FrozenQueries } from '@/components/layout/frozen-queries/FrozenQueries';
import { LogoutButton } from '@/features/auth/logout-button/LogoutButton';
import { RouteErrorBoundary } from '@/components/layout/route-error-boundary/RouteErrorBoundary';
import { RouteSuspense } from '@/components/layout/route-suspense/RouteSuspense';
import { FoundationErrorState } from '@/features/foundation/FoundationErrorState';
import { RouteLoadErrorState } from '@/features/foundation/RouteLoadErrorState';
import { PlaceholderPage } from '@/features/not-found/PlaceholderPage';
import { useMaterializeRecurrences } from '@/features/recurrences/useMaterializeRecurrences';
import { useWorkspaceTimeZone } from '@/features/auth/useWorkspaceTimeZone';
import { useAmountPrivacy } from '@/hooks/use-amount-privacy';
import { useStoredAmountPrivacy } from '@/features/settings/interface/amount-privacy/useAmountsHidden';
import { useStoredAppearance } from '@/features/settings/interface/appearance/useStoredAppearance';
import { useStoredLanguage } from '@/features/settings/interface/language/useStoredLanguage';
import { useImportLocalChoices } from '@/features/local-choices-import/useImportLocalChoices';
import { getRouteTitleKey } from '@/lib/navigation';
import { normalizePath } from '@/lib/routeTable';
import { DashboardPageFallback } from '@/features/dashboard/DashboardPageFallback';
import {
  buildAuthenticatedRoutes,
  DashboardPage,
  matchAuthenticatedRoute,
  preloadRoute,
} from './AuthenticatedApp.routes';

/**
 * The application once a session exists: shell, routing and the foundation
 * probe. Rendered by AuthGate only for an authenticated request.
 */
export function AuthenticatedApp() {
  // The value is unused: rendering again is what makes every formatter below read the new choice.
  useAmountPrivacy();
  useStoredAmountPrivacy();
  useStoredAppearance();
  useStoredLanguage();
  useImportLocalChoices();
  const [path, setPath] = useState(() => normalizePath(window.location.pathname));
  const [isNavigating, startTransition] = useTransition();
  // AuthGate only renders this tree once the session query already resolved
  // to an authenticated, workspace-bound user, so this read is a cache hit:
  // no extra request and no loading state to handle here.
  const workspaceTimeZone = useWorkspaceTimeZone();
  useMaterializeRecurrences();
  const status = useQuery({
    queryKey: ['foundation-status'],
    queryFn: async ({ signal }) => {
      const response = await getFoundationStatus({
        baseUrl: window.location.origin,
        signal,
        throwOnError: true,
      });

      return response.data;
    },
  });

  const runningVersion = status.isError ? null : status.data?.version;
  const routes = useMemo(
    () => buildAuthenticatedRoutes(workspaceTimeZone, runningVersion),
    [workspaceTimeZone, runningVersion],
  );
  const matched = matchAuthenticatedRoute(routes, path);
  const scrolledPath = useRef(path);

  // The document keeps its scroll across pushState, so a new page would open
  // where the previous one left off. A query change on the same page does not.
  useLayoutEffect(() => {
    if (scrolledPath.current === path) return;
    scrolledPath.current = path;
    window.scrollTo(0, 0);
  }, [path]);

  // The page already renders the canonical path; show it in the address bar too. Absolute, so a
  // path starting with two slashes stays on this origin.
  useLayoutEffect(() => {
    const { origin, pathname, search, hash } = window.location;
    const canonical = normalizePath(pathname);
    if (canonical === pathname) return;
    window.history.replaceState(window.history.state, '', `${origin}${canonical}${search}${hash}`);
  }, []);

  // A path change is a transition: React keeps the page on screen until the
  // next page's chunk is ready, so in-app navigation never flashes a fallback.
  const navigateTo = useCallback(
    (nextPath: string) => {
      startTransition(() => setPath(nextPath));
    },
    [startTransition],
  );

  useEffect(() => {
    function updatePath() {
      navigateTo(normalizePath(window.location.pathname));
    }

    window.addEventListener('popstate', updatePath);
    // A redirect rendered on the first paint dispatches popstate from its own effect, which runs
    // before this one registers the listener: catch up once, a no-op when the path is unchanged.
    updatePath();
    return () => window.removeEventListener('popstate', updatePath);
  }, [navigateTo]);

  let content;
  if (matched) {
    content = matched.route.render(matched.match);
  } else if (path !== '/') {
    content = <PlaceholderPage />;
  } else if (status.isPending) {
    // The probe gate has a final layout to reproduce: the dashboard in its own
    // loading state, drawn without fetching until the API answers.
    content = (
      <FrozenQueries>
        <DashboardPage />
      </FrozenQueries>
    );
  } else if (status.isError) {
    content = (
      <FoundationErrorState
        retry={() => {
          void status.refetch();
        }}
      />
    );
  } else {
    content = <DashboardPage apiVersion={status.data.apiVersion} />;
  }
  return (
    <AppShell
      accountSlot={path === '/parameters/profile' ? <LogoutButton /> : undefined}
      isNavigating={isNavigating}
      onNavigationIntent={preloadRoute}
      path={path}
      setPath={navigateTo}
    >
      <RouteErrorBoundary
        fallback={<RouteLoadErrorState titleKey={getRouteTitleKey(path)} />}
        resetKey={path}
      >
        <RouteSuspense
          fallback={path === '/' ? <DashboardPageFallback /> : undefined}
          titleKey={getRouteTitleKey(path)}
        >
          {content}
        </RouteSuspense>
      </RouteErrorBoundary>
    </AppShell>
  );
}
