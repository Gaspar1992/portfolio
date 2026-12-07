import './dev-compiler';
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';

// GitHub Pages SPA redirect handling
try {
  const redirect = sessionStorage.getItem('redirect');
  if (redirect) {
    sessionStorage.removeItem('redirect');
    const url = new URL(redirect, window.location.origin);
    if (url.origin === window.location.origin && url.pathname !== '/') {
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  }
} catch {
  // Ignore invalid redirect URLs or restricted sessionStorage
}

bootstrapApplication(App, appConfig).catch((err) => console.error(err));
