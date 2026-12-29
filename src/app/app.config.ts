import {
  type ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { LocaleService, ViewModeService } from '@core';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideBrowserGlobalErrorListeners(),
    provideAppInitializer(() => inject(ViewModeService).initializeCinemaStyles()),
    provideAppInitializer(() => inject(LocaleService).loadCopy()),
  ],
};
