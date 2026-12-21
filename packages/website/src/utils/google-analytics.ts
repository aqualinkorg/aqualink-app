import React from 'react';
import ReactGA from 'react-ga4';

const GA_TRACKING_ID = process.env.REACT_APP_GA_TRACKING_ID || '';
if (process.env.IS_PROD && !GA_TRACKING_ID) {
  throw new Error(
    'You appear to be trying to do a production build, but no Google Analytics' +
      ' tracking id was provided!\nEither set GA_TRACKING_ID as an env variable, or set up a' +
      ' .env.prod file.',
  );
}

const GA_TAG_MANAGER_ID = process.env.REACT_APP_GA_TAG_MANAGER_ID || '';

if (process.env.IS_PROD && !GA_TAG_MANAGER_ID) {
  throw new Error(
    'You appear to be trying to do a production build, but no Google Analytics' +
      ' tag manager id was provided!\nEither set REACT_APP_GA_TAG_MANAGER_ID as an env variable, or set up a' +
      ' .env.prod file.',
  );
}

export const useGATagManager = () => {
  const getScript = () => `
    (function (w, d, s, l, i) {
      w[l] = w[l] || [];
      w[l].push({"gtm.start": new Date().getTime(), event:"gtm.js"});
      var f = d.getElementsByTagName(s)[0],
        j = d.createElement(s),
        dl = l != "dataLayer" ? "&l=" + l : "";
      j.async = true;
      j.src = "https://www.googletagmanager.com/gtm.js?id=" + i + dl;
      f.parentNode.insertBefore(j,f);
    })(
      window,
      document,
      "script",
      "dataLayer",
      "${GA_TAG_MANAGER_ID}",
    );
  `;

  // biome-ignore lint/correctness/useExhaustiveDependencies: pre-existing, kept when switching from ESLint
  React.useEffect(() => {
    const script = document.createElement('script');
    script.innerHTML = getScript();
    document.head.appendChild(script);

    return () => {
      document.head.removeChild(script);
    };
  }, [GA_TAG_MANAGER_ID]);
};

export const initGA = () => {
  if (!GA_TRACKING_ID) {
    return;
  }
  ReactGA.initialize(GA_TRACKING_ID);
  // TODO - test if custome page path is needed.
  // ReactGA.send("pageview");
  ReactGA.send({
    hitType: 'pageview',
    page: window.location.pathname + window.location.search,
  });
};

export enum GaCategory {
  BUTTON_CLICK = 'Button Click',
}

export enum GaAction {
  // Button clicks
  LANDING_PAGE_BUTTON_CLICK = 'Landing page button click',
  SIDE_MENU_BUTTON_CLICK = 'Side menu button click',
  MAP_PAGE_BUTTON_CLICK = 'Map page button click',
  NAV_BAR_BUTTON_CLICK = 'Nav bar button click',
}

export const trackButtonClick = (
  category: GaCategory,
  action: GaAction,
  label?: string,
) => {
  ReactGA.event({
    category,
    action,
    label,
  });
};
