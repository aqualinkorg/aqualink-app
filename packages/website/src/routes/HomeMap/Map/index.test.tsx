import React from 'react';
import { Provider } from 'react-redux';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import configureStore from 'redux-mock-store';
import theme from 'layout/App/theme';
import HomepageMap from '.';

vi.mock('maplibre-gl', () => ({
  setWorkerUrl: vi.fn(),
}));

vi.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}));

vi.mock('react-map-gl/maplibre', () => ({
  default: ({ children, id }: { children: React.ReactNode; id?: string }) => (
    <div id={id}>{children}</div>
  ),
  Layer: () => null,
  Marker: () => null,
  NavigationControl: () => null,
  Source: ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  ),
  useMap: () => ({ current: null }),
}));

vi.mock('./GlobeMarkers', () => ({
  GlobeSiteMarkers: () => <div data-testid="globe-markers" />,
}));

vi.mock('./sofarLayers', () => ({
  SATELLITE_IMAGERY_LAYER_NAME: 'Satellite Imagery',
  SOFAR_LAYERS: [],
  SST_ANOMALY_LAYER: { name: 'SST Anomaly' },
  sofarTileUrl: () => '',
  useLatestOisstAnomalyWmsUrl: () => null,
}));

vi.mock('./InfoDialog', () => ({ InfoDialog: () => null }));
vi.mock('./Legend', () => ({ default: () => null }));
vi.mock('./alertLevelLegend', () => ({ default: () => null }));
vi.mock('./LayerSwitcher', () => ({ default: () => null }));

const mockStore = configureStore([]);

test('keeps the globe mounted while the site list is loading', () => {
  const store = mockStore({
    sitesList: {
      loading: true,
      list: undefined,
      error: null,
      filters: {},
    },
    homepage: {
      siteOnMap: null,
      searchResult: null,
    },
  });

  render(
    <Provider store={store}>
      <ThemeProvider theme={theme}>
        <HomepageMap initialCenter={{ lat: 0, lng: 121.3 }} initialZoom={3} />
      </ThemeProvider>
    </Provider>,
  );

  expect(document.getElementById('sites-map')).toBeTruthy();
  expect(screen.getByTestId('globe-markers')).toBeTruthy();
  expect(document.querySelector('mock-circularprogress')).toBeTruthy();
});
