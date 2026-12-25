import React, { lazy, Suspense, useState, useEffect } from 'react';
import { ThemeProvider, StyledEngineProvider } from '@mui/material/styles';
import {
  BrowserRouter as Router,
  Routes,
  Navigate,
  Route,
} from 'react-router-dom';
import { useAppDispatch } from 'store/hooks';
import { getAuth, onAuthStateChanged } from 'firebase/auth';

import { getSelf } from 'store/User/userSlice';
import { useGATagManager } from 'utils/google-analytics';
import HomeMap from 'routes/HomeMap';
import app from '../../firebase';
import ErrorBoundary from './ErrorBoundary';
import theme from './theme';

import 'leaflet/dist/leaflet.css';
import './App.css';
import '../../assets/css/bootstrap.css';
import '../../assets/css/leaflet.css';

const LandingPage = lazy(() => import('routes/Landing'));
const Terms = lazy(() => import('routes/Terms'));
const Uploads = lazy(() => import('routes/Uploads'));
const SpotterInfo = lazy(() => import('routes/SpotterInfo'));
const MonitoringRoutes = lazy(() => import('routes/MonitoringRoutes'));
const NotFound = lazy(() => import('routes/NotFound'));
const SiteRoutes = lazy(() => import('routes/SiteRoutes'));
const About = lazy(() => import('routes/About'));
const RegisterSite = lazy(() => import('routes/RegisterSite'));
const Buoy = lazy(() => import('routes/Buoy'));
const Drones = lazy(() => import('routes/Drones'));
const Faq = lazy(() => import('routes/Faq'));
const Dashboard = lazy(() => import('routes/Dashboard'));
const Spotter = lazy(() => import('routes/Spotter'));
const Tracker = lazy(() => import('routes/Tracker'));
const Examples = lazy(() => import('routes/Examples'));
const Projects = lazy(() => import('routes/Projects'));
const Blog = lazy(() => import('routes/Blog'));

function App() {
  const [render, setRender] = useState<boolean>(false);
  const dispatch = useAppDispatch();
  useGATagManager();

  useEffect(() => {
    if (app) {
      const auth = getAuth(app);
      onAuthStateChanged(auth, (user) => {
        if (user) {
          // User is signed in
          user
            .getIdToken()
            .then((token) => {
              dispatch(getSelf(token));
            })
            .catch(console.error);
        }
      });
    }
    setRender(true);
  }, [dispatch]);

  return (
    <StyledEngineProvider injectFirst>
      <ThemeProvider theme={theme}>
        <Router>
          <ErrorBoundary>
            <div id="app">
              {render && (
                <Suspense fallback={null}>
                  <Routes>
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/map" element={<HomeMap />} />
                    <Route path="/examples" element={<Examples />} />
                    <Route path="/projects" element={<Projects />} />
                    <Route path="/blog" element={<Blog />} />
                    <Route path="/about" element={<About />} />
                    <Route path="/register" element={<RegisterSite />} />
                    <Route path="/buoy" element={<Buoy />} />
                    <Route path="/drones" element={<Drones />} />
                    <Route path="/faq" element={<Faq />} />
                    <Route path="/terms" element={<Terms />} />
                    <Route
                      path="/reefs/:id"
                      element={<Navigate to="/" replace />}
                    />
                    <Route path="/sites/*" element={<SiteRoutes />} />
                    <Route path="/uploads" element={<Uploads />} />
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/spotter" element={<Spotter />} />
                    <Route path="/tracker" element={<Tracker />} />
                    <Route
                      path="/collections/:collectionName"
                      element={<Dashboard />}
                    />
                    <Route path="/spotter-info" element={<SpotterInfo />} />
                    <Route
                      path="/monitoring/*"
                      element={<MonitoringRoutes />}
                    />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              )}
            </div>
          </ErrorBoundary>
        </Router>
      </ThemeProvider>
    </StyledEngineProvider>
  );
}

export default App;
