import siteServices from 'services/siteServices';
import type { SiteResponse } from 'store/Sites/types';
import { loadSitesList } from './prefetchSites';

vi.mock('services/siteServices', () => ({
  default: {
    getSites: vi.fn(),
  },
}));

const sites = [{ id: 7 }] as SiteResponse[];

beforeEach(() => {
  window.AQUALINK_SITES = undefined;
  vi.mocked(siteServices.getSites).mockReset();
});

test('uses the document prefetch instead of a second list request', async () => {
  window.AQUALINK_SITES = Promise.resolve(sites);

  await expect(loadSitesList()).resolves.toBe(sites);
  expect(siteServices.getSites).not.toHaveBeenCalled();
  expect(window.AQUALINK_SITES).toBeUndefined();
});

test('falls back to axios when the prefetch fails', async () => {
  const rejected = Promise.reject(new Error('offline'));
  rejected.catch(() => {});
  window.AQUALINK_SITES = rejected;
  vi.mocked(siteServices.getSites).mockResolvedValue({
    data: sites,
  } as Awaited<ReturnType<typeof siteServices.getSites>>);

  await expect(loadSitesList()).resolves.toBe(sites);
  expect(siteServices.getSites).toHaveBeenCalledTimes(1);
});

test('shares one request between overlapping callers', async () => {
  vi.mocked(siteServices.getSites).mockResolvedValue({
    data: sites,
  } as Awaited<ReturnType<typeof siteServices.getSites>>);

  const [first, second] = await Promise.all([loadSitesList(), loadSitesList()]);

  expect(first).toBe(sites);
  expect(second).toBe(sites);
  expect(siteServices.getSites).toHaveBeenCalledTimes(1);
});
