/** The design's interface icons, as line paths in a 24 x 24 box. Category icons come from @baito/tokens */
export const iconPaths = {
  home: "M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z",
  map: "M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20",
  heart: "M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z",
  send: "M21 4L10 15M21 4l-7 17-4-6-6-4z",
  person: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4.5 21c.8-4 3.8-6 7.5-6s6.7 2 7.5 6",
  pin: "M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z",
  bell: "M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9M10 20a2.2 2.2 0 0 0 4 0",
  search: "M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0M20.5 20.5L16 16",
  back: "M15 5l-7 7 7 7",
  check: "M5 12.5l4.5 4.5L19 7.5",
  close: "M6 6l12 12M18 6L6 18",
} as const;

export type IconName = keyof typeof iconPaths;
