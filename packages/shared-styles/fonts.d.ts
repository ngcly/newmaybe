import type { Plugin } from 'vite';

export const FONT_VERSION: string;
export const PREVIOUS_FONT_VERSIONS: string[];
export const FONT_STYLESHEET_PATH: string;
export const FONT_STUDY_STYLESHEET_PATH: string;
export function fontStylesheetUrl(options?: { dev?: boolean; sheet?: 'core' | 'study' }): string;
export function sharedFonts(options?: { includeStudyFonts?: boolean }): Plugin;
