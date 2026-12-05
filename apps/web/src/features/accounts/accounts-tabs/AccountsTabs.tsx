import { useTranslation } from 'react-i18next';
import { TabsNav } from '@/components/ui/tabs-nav/TabsNav';

type AccountsTabPath = '/accounts' | '/accounts/groups' | '/accounts/emergency-fund';

/** Sub-navigation of the account pages: the accounts, their groups, then the emergency fund. */
export function AccountsTabs({ path }: { path: AccountsTabPath }) {
  const { t } = useTranslation();
  const tabs = [
    { href: '/accounts', label: t('accounts.tabs.accounts') },
    { href: '/accounts/groups', label: t('accounts.tabs.groups') },
    { href: '/accounts/emergency-fund', label: t('accounts.tabs.emergencyFund') },
  ];

  return (
    <TabsNav
      items={tabs.map((tab) => ({
        id: tab.href,
        active: path === tab.href,
        href: tab.href,
        label: tab.label,
      }))}
      label={t('accounts.tabs.label')}
    />
  );
}
