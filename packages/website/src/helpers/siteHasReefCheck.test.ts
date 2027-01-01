import { mockSite } from 'mocks/mockSite';
import { siteHasReefCheck } from './siteUtils';

describe('siteHasReefCheck', () => {
  it('uses the list flag and ignores missing reef-check rows', () => {
    expect(
      siteHasReefCheck({
        ...mockSite,
        hasReefCheckSite: true,
        reefCheckSites: [],
      }),
    ).toBe(true);
    expect(
      siteHasReefCheck({
        ...mockSite,
        hasReefCheckSite: false,
      }),
    ).toBe(false);
  });

  it('falls back to detail rows when the flag is absent', () => {
    expect(
      siteHasReefCheck({
        ...mockSite,
        reefCheckSites: [{ id: 'rc-1' } as never],
      }),
    ).toBe(true);
    expect(siteHasReefCheck(mockSite)).toBe(false);
  });
});
