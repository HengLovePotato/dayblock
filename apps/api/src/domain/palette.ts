/** Area colours. Keep in sync with the `areas_color_palette` CHECK constraint and the web app. */
export const AREA_COLORS = [
  'slate',
  'blue',
  'teal',
  'green',
  'amber',
  'orange',
  'rose',
  'violet',
] as const;

export type AreaColor = (typeof AREA_COLORS)[number];
