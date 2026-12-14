// Muse V2.1 · semantic aliases resolved from VARIABLES.csv and TYPE.csv
export const palettes = {
  light: {
    bg: '#FFFFFF',
    surface: '#F6F6F3',
    hover: '#E5E5E0',
    border: '#C8C8C1',
    text: '#000000',
    muted: '#62625B',
    selected: '#33332E',
    onSelected: '#FFFFFF',
    accent: '#E60023',
    onAccent: '#FFFFFF',
    focus: '#435EE5',
    success: '#176B42',
    warning: '#855000',
    error: '#B42332',
    controlBorder: '#898982',
    accentHover: '#CC001F',
    accentPressed: '#AD001A',
  },
  dark: {
    bg: '#121212',
    surface: '#1C1C1C',
    hover: '#292929',
    border: '#383838',
    text: '#F6F6F3',
    muted: '#ACACA7',
    selected: '#F6F6F3',
    onSelected: '#121212',
    accent: '#FF5067',
    onAccent: '#121212',
    focus: '#A1B3FF',
    success: '#83D6A8',
    warning: '#F6C77A',
    error: '#FFA0AA',
    controlBorder: '#777772',
    accentHover: '#FF687D',
    accentPressed: '#FF8193',
  },
} as const;
export const space = [0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64] as const;
export const radius = [8, 12, 16, 24, 999] as const;
export const size = [12, 14, 16, 20, 24, 28, 32, 36] as const;
export const typography = {
  Caption: {
    family: 'Inter',
    fontSize: 12,
    lineHeight: 18,
    weight: 400,
  },
  Label: {
    family: 'Inter',
    fontSize: 14,
    lineHeight: 20,
    weight: 500,
  },
  Body: {
    family: 'Inter',
    fontSize: 16,
    lineHeight: 24,
    weight: 400,
  },
  BodySmall: {
    family: 'Inter',
    fontSize: 14,
    lineHeight: 22,
    weight: 400,
  },
  Section: {
    family: 'Inter',
    fontSize: 20,
    lineHeight: 28,
    weight: 600,
  },
  Title: {
    family: 'Inter',
    fontSize: 28,
    lineHeight: 36,
    weight: 600,
  },
  Display: {
    family: 'Inter',
    fontSize: 36,
    lineHeight: 44,
    weight: 700,
  },
  ThaiBody: {
    family: 'Noto Sans Thai',
    fontSize: 16,
    lineHeight: 28,
    weight: 400,
  },
} as const;
