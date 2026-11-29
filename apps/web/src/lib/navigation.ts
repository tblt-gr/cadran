import type { ParseKeys } from 'i18next';
import type { IconName } from '@/components/ui/icon/Icon';
import { resolveRoute, type NavId } from '@/lib/routeTable';

export interface NavigationItem {
  href: string;
  icon: IconName;
  labelKey: ParseKeys;
  match: (pathname: string) => boolean;
}

function destination(id: NavId, href: string, icon: IconName, labelKey: ParseKeys): NavigationItem {
  return { href, icon, labelKey, match: (path) => resolveRoute(path).page.nav === id };
}

export const navigationItems: NavigationItem[] = [
  destination('home', '/', 'home', 'navigation.home'),
  destination('budget', '/budget', 'budget', 'navigation.budget'),
  destination('accounts', '/accounts', 'accounts', 'navigation.accounts'),
  destination('investments', '/investments', 'investments', 'navigation.investments'),
  destination('settings', '/parameters/interface', 'settings', 'navigation.settings'),
];

export function getRouteTitleKey(pathname: string): ParseKeys {
  return resolveRoute(pathname).page.titleKey;
}
