import siteServices from 'services/siteServices';
import type { SiteResponse } from 'store/Sites/types';

declare global {
  interface Window {
    AQUALINK_SITES?: Promise<SiteResponse[]>;
  }
}

let sitesInflight: Promise<SiteResponse[]> | null = null;

async function readSites(): Promise<SiteResponse[]> {
  const prefetched = window.AQUALINK_SITES;
  if (prefetched) {
    // One page load shares this promise. Drop it so a later refetch hits the API.
    // eslint-disable-next-line fp/no-mutation
    window.AQUALINK_SITES = undefined;
    try {
      return await prefetched;
    } catch {
      // The early request failed. Fall through to axios.
    }
  }

  const { data } = await siteServices.getSites();
  return data;
}

/** List payload for the map. Uses the inline /map prefetch when the browser already started it. */
export function loadSitesList(): Promise<SiteResponse[]> {
  if (!sitesInflight) {
    // eslint-disable-next-line fp/no-mutation
    sitesInflight = readSites().finally(() => {
      // eslint-disable-next-line fp/no-mutation
      sitesInflight = null;
    });
  }
  return sitesInflight;
}
