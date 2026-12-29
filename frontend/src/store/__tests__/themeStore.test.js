import { afterEach, describe, expect, it } from 'vitest';
import { useThemeStore } from '../themeStore.js';

describe('themeStore', () => {
  afterEach(() => {
    useThemeStore.getState().setPreference('system');
  });

  it('cycles light, dark, and system theme preferences', () => {
    expect(useThemeStore.getState().preference).toBe('system');

    useThemeStore.getState().setPreference('dark');
    expect(useThemeStore.getState().preference).toBe('dark');

    useThemeStore.getState().setPreference('light');
    expect(useThemeStore.getState().preference).toBe('light');

    useThemeStore.getState().setPreference('system');
    expect(useThemeStore.getState().preference).toBe('system');
  });
});
