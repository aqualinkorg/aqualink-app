import type { User } from 'store/User/types';
import type { Site } from 'store/Sites/types';

export const findAdministeredSite = (
  user: User | null,
  siteId: number,
): Site | undefined =>
  user?.administeredSites?.find((item) => item.id === siteId);
