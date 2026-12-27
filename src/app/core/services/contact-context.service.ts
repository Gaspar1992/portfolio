import { Injectable, signal } from '@angular/core';

export interface ContactInquiryContext {
  projectId: string;
  projectSlug: string | null;
  projectName: string;
  projectCategory: string | null;
  layerCode: string | null;
  layerTitle: string | null;
  adrCode: string | null;
  adrTitle: string | null;
  briefText: string;
}

@Injectable({
  providedIn: 'root',
})
export class ContactContextService {
  readonly context = signal<ContactInquiryContext | null>(null);

  setContext(context: ContactInquiryContext): void {
    this.context.set(context);
  }

  clearContext(): void {
    this.context.set(null);
  }
}
