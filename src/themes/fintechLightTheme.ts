import { defineTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';

export const fintechLightTheme = defineTheme({
  name: 'fintech-light',
  extends: neutralTheme,
  tokens: {
    '--color-background-body': ['#F8FAFC', '#F8FAFC'],
    '--color-background-surface': ['#FFFFFF', '#FFFFFF'],
    '--color-background-card': ['#FFFFFF', '#FFFFFF'],
    '--color-background-popover': ['#FFFFFF', '#FFFFFF'],
    '--color-background-muted': ['#F1F5F9', '#F1F5F9'],
    '--color-border': ['#E2E8F0', '#E2E8F0'],
    '--color-border-emphasized': ['#CBD5E1', '#CBD5E1'],
    '--color-border-control': ['#CBD5E1', '#CBD5E1'],
    '--color-text-primary': ['#0F172A', '#0F172A'],
    '--color-text-secondary': ['#475569', '#475569'],
    '--color-accent': ['#0F172A', '#0F172A'],
    '--color-accent-muted': ['#E2E8F0', '#E2E8F0'],
    '--color-text-accent': ['#0F172A', '#0F172A'],
    '--color-icon-accent': ['#0F172A', '#0F172A'],
    '--color-on-accent': ['#FFFFFF', '#FFFFFF'],
    '--color-info': ['#2563EB', '#2563EB'],
    '--color-text-info': ['#1D4ED8', '#1D4ED8'],
    '--color-success': ['#059669', '#059669'],
    '--color-text-success': ['#047857', '#047857'],
    '--color-warning': ['#D97706', '#D97706'],
    '--color-text-warning': ['#B45309', '#B45309'],
    '--color-error': ['#DC2626', '#DC2626'],
    '--color-text-error': ['#B91C1C', '#B91C1C'],
  },
});
