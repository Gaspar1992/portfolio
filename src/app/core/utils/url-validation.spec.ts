import { describe, expect, it } from 'vitest';
import {
  isSafeHttpUrl,
  isSafeImageUrlOrAssetPath,
  isSafeRelativeAssetPath,
} from './url-validation.mjs';

describe('url-validation', () => {
  describe('isSafeHttpUrl', () => {
    it('accepts valid https and http URLs', () => {
      expect(isSafeHttpUrl('https://github.com/Gaspar1992')).toBe(true);
      expect(isSafeHttpUrl('http://example.com/path?q=1#hash')).toBe(true);
      expect(isSafeHttpUrl('HTTPS://linkedin.com/in/grodriguez1992')).toBe(true);
    });

    it('rejects non-HTTP(S) schemes and malformed values', () => {
      const invalidValues = [
        'javascript:alert(1)',
        'JAVASCRIPT:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'data:text/plain,inert-marker',
        'file:///etc/passwd',
        'mailto:user@example.com',
        'ftp://example.com/file',
        'invalid-scheme:inert-marker',
        '//example.com/protocol-relative',
        'images/projects/diagram.svg',
        'http:missing-slashes',
        'https://',
        '',
        '   ',
        'https://example.com/\nnewline',
        null,
        undefined,
        123,
      ];

      for (const value of invalidValues) {
        expect(isSafeHttpUrl(value)).toBe(false);
      }
    });
  });

  describe('isSafeRelativeAssetPath', () => {
    it('accepts clean relative local asset paths', () => {
      expect(isSafeRelativeAssetPath('profile-photo-medium.webp')).toBe(true);
      expect(isSafeRelativeAssetPath('images/projects/angular-helpers-architecture.svg')).toBe(
        true
      );
      expect(isSafeRelativeAssetPath('images/projects/angular-helpers-architecture-noir.svg')).toBe(
        true
      );
    });

    it('rejects traversal, leading slashes, backslashes, and scheme prefixes', () => {
      const invalidPaths = [
        '../secret.webp',
        'images/../../etc/passwd',
        './profile-photo-medium.webp',
        '/images/photo.webp',
        '//cdn.example.com/photo.webp',
        'images\\photo.webp',
        'javascript:alert(1)',
        'data:image/png;base64,abc',
        'file:///etc/passwd',
        'https://example.com/photo.webp',
        'invalid-scheme:inert-marker',
        'images//photo.webp',
        ' profile-photo-medium.webp ',
        '',
        null,
        undefined,
      ];

      for (const value of invalidPaths) {
        expect(isSafeRelativeAssetPath(value)).toBe(false);
      }
    });
  });

  describe('isSafeImageUrlOrAssetPath', () => {
    it('accepts both safe HTTP(S) URLs and safe relative asset paths', () => {
      expect(isSafeImageUrlOrAssetPath('https://cdn.example.com/avatar.webp')).toBe(true);
      expect(isSafeImageUrlOrAssetPath('profile-photo-medium.webp')).toBe(true);
      expect(isSafeImageUrlOrAssetPath('images/projects/diagram.svg')).toBe(true);
    });

    it('rejects unsafe schemes and path traversal', () => {
      expect(isSafeImageUrlOrAssetPath('javascript:alert(1)')).toBe(false);
      expect(isSafeImageUrlOrAssetPath('data:image/svg+xml,<svg/>')).toBe(false);
      expect(isSafeImageUrlOrAssetPath('file:///tmp/photo.png')).toBe(false);
      expect(isSafeImageUrlOrAssetPath('../photo.png')).toBe(false);
      expect(isSafeImageUrlOrAssetPath('/photo.png')).toBe(false);
    });
  });
});
