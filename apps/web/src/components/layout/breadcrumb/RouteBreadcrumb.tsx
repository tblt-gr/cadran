import type { MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { handleClientNavigation } from '@/hooks/use-client-navigation';
import { Breadcrumb } from './Breadcrumb';
import { breadcrumbItems } from './breadcrumbRoutes';
import { useBreadcrumbAccountValue } from './BreadcrumbContext';
import { useLocationSearch } from './useLocationSearch';

export function RouteBreadcrumb({
  path,
  onNavigate,
}: {
  path: string;
  onNavigate: (event: MouseEvent<HTMLAnchorElement>, href: string) => void;
}) {
  const { i18n, t } = useTranslation();
  const account = useBreadcrumbAccountValue(path);
  const search = useLocationSearch();

  function follow(event: MouseEvent<HTMLAnchorElement>, href: string) {
    // The default tab of the page on screen: only the query changes, which pages learn from
    // popstate, whereas the shell ignores a navigation to the current path.
    if (href === window.location.pathname) handleClientNavigation(event, href);
    else onNavigate(event, href);
  }

  return (
    <Breadcrumb
      items={breadcrumbItems(path, t, account, i18n.language, search)}
      onNavigate={follow}
    />
  );
}
