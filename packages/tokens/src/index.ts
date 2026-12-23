// The design's colours, sizes and category icons, shared by the website and the mobile app.
// Sizes are numbers: CSS pixels on the web, density-independent points in React Native.

export const colors = {
  light: {
    background: "#FFFFFF",
    surface: "#FFFFFF",
    surfaceMuted: "#F1F4F8",
    surfaceSubtle: "#F4F6F9",
    surfaceSelected: "#EEF3FF",
    textPrimary: "#0B1B33",
    textSecondary: "#4A5568",
    textPlaceholder: "#5A6578",
    textLink: "#2457F5",
    textPlace: "#1F6480",
    textAccent: "#B23A1C",
    textError: "#B3261E",
    icon: "#3C4A60",
    borderSubtle: "#E3E8EF",
    borderControl: "#7F8B9E",
    borderError: "#B3261E",
    focusRing: "#2457F5",
    actionPrimary: "#2457F5",
    actionPrimaryPressed: "#1B43C4",
    onActionPrimary: "#FFFFFF",
    actionStrong: "#0B1B33",
    onActionStrong: "#FFFFFF",
    actionQuiet: "#F1F4F8",
    onActionQuiet: "#0B1B33",
    accent: "#D9482A",
    rating: "#B97300",
    scrim: "rgba(11, 27, 51, 0.45)",
    statusNewBackground: "#EAF0FF",
    statusNewText: "#1B43C4",
    statusViewedBackground: "#E8ECF2",
    statusViewedText: "#3C4A60",
    statusAcceptedBackground: "#E7F4EC",
    statusAcceptedText: "#0F6331",
    statusRejectedBackground: "#F6E1E6",
    statusRejectedText: "#8F2944",
    statusReviewBackground: "#FCEFD9",
    statusReviewText: "#7A4800",
    mapLand: "#EEF1F5",
    mapBlock: "#E1E6ED",
    mapRoad: "#FFFFFF",
    mapPark: "#D3E4C5",
    mapWater: "#CFE3F1",
    mapLabel: "#56627A"
  },
  dark: {
    background: "#0A1424",
    surface: "#121F35",
    surfaceMuted: "#1B2A43",
    surfaceSubtle: "#0F1A2D",
    surfaceSelected: "#1A2F5C",
    textPrimary: "#F1F5FB",
    textSecondary: "#B3BFD1",
    textPlaceholder: "#9FADC2",
    textLink: "#8FB0FF",
    textPlace: "#84C8E0",
    textAccent: "#FF9C84",
    textError: "#FFA39B",
    icon: "#C2CCDA",
    borderSubtle: "#273650",
    borderControl: "#71819B",
    borderError: "#FFA39B",
    focusRing: "#8FB0FF",
    actionPrimary: "#2F61F6",
    actionPrimaryPressed: "#2450D6",
    onActionPrimary: "#FFFFFF",
    actionStrong: "#F1F5FB",
    onActionStrong: "#0B1B33",
    actionQuiet: "#1B2A43",
    onActionQuiet: "#F1F5FB",
    accent: "#FF7A5C",
    rating: "#F0B24A",
    scrim: "rgba(3, 8, 16, 0.65)",
    statusNewBackground: "#1C326B",
    statusNewText: "#B5CAFF",
    statusViewedBackground: "#2A3952",
    statusViewedText: "#D0D8E4",
    statusAcceptedBackground: "#123B2A",
    statusAcceptedText: "#8FE0B0",
    statusRejectedBackground: "#47202D",
    statusRejectedText: "#FFB3C4",
    statusReviewBackground: "#402E12",
    statusReviewText: "#FFD08A",
    mapLand: "#15223A",
    mapBlock: "#1D2C47",
    mapRoad: "#33445F",
    mapPark: "#1F3B30",
    mapWater: "#123650",
    mapLabel: "#AEBBCF"
  }
} as const;

/** Keys are design names; each app maps its category slugs to them. `icon` is an SVG path in a 24 x 24 box, drawn as a line */
export const categories = {
  sales: {
    light: {
      background: "#FDE7DF",
      foreground: "#B23A1C"
    },
    dark: {
      background: "#41231C",
      foreground: "#FFB19C"
    },
    icon: "M5 8h14l-1 12H6L5 8z M9 8V6a3 3 0 0 1 6 0v2"
  },
  service: {
    light: {
      background: "#FCEFD9",
      foreground: "#8A5200"
    },
    dark: {
      background: "#3D2D14",
      foreground: "#F6C67A"
    },
    icon: "M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z M16 11h2a2 2 0 0 1 0 4h-2 M8 3v3 M12 3v3"
  },
  agriculture: {
    light: {
      background: "#E3F0DC",
      foreground: "#2F6B2A"
    },
    dark: {
      background: "#1E3A22",
      foreground: "#A6D99B"
    },
    icon: "M12 21V11 M12 11C12 6 8 4 4 4c0 4 3 7 8 7z M12 14c0-4 3-6 8-6 0 4-3 6-8 6z"
  },
  construction: {
    light: {
      background: "#ECE5DA",
      foreground: "#6A5236"
    },
    dark: {
      background: "#373026",
      foreground: "#DCC5A3"
    },
    icon: "M3 7l9-4 9 4v10l-9 4-9-4V7z M3 7l9 4 9-4 M12 11v10"
  },
  education: {
    light: {
      background: "#E2E8F6",
      foreground: "#2E4C8F"
    },
    dark: {
      background: "#1F2F55",
      foreground: "#AFC4F7"
    },
    icon: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z M4 19a2 2 0 0 1 2-2h13 M9 8h6"
  },
  health: {
    light: {
      background: "#F6E1E6",
      foreground: "#A3324F"
    },
    dark: {
      background: "#43212C",
      foreground: "#FBAFC1"
    },
    icon: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z"
  },
  transport: {
    light: {
      background: "#DCEFEE",
      foreground: "#0F5C5A"
    },
    dark: {
      background: "#123B3B",
      foreground: "#8AD6D2"
    },
    icon: "M2 17.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0z M15 17.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0z M5.5 17.5L9 10h6l3.5 7.5 M12 17.5L9 10 M7 6h4 M15 10l-1.5-4H16"
  },
  it: {
    light: {
      background: "#E7E2F3",
      foreground: "#5B3F99"
    },
    dark: {
      background: "#32284F",
      foreground: "#CBB8F8"
    },
    icon: "M4 5h16v11H4z M2 19h20 M10 9l-2 2 2 2 M14 9l2 2-2 2"
  },
  office: {
    light: {
      background: "#E8ECF2",
      foreground: "#3C4A60"
    },
    dark: {
      background: "#29364C",
      foreground: "#C6D1E0"
    },
    icon: "M3 8h18v12H3z M8 8V5h8v3 M3 13h18"
  },
  other: {
    light: {
      background: "#EDF0F5",
      foreground: "#3C4A60"
    },
    dark: {
      background: "#243147",
      foreground: "#C6D1E0"
    },
    icon: "M5 5h5v5H5z M14 5h5v5h-5z M5 14h5v5H5z M14 14h5v5h-5z"
  }
} as const;

export const fontFamily = "Manrope";

/** letterSpacing is in pixels */
export const type = {
  hero: {
    fontSize: 64,
    lineHeight: 67,
    fontWeight: "800",
    letterSpacing: -3.5
  },
  display: {
    fontSize: 38,
    lineHeight: 42,
    fontWeight: "800",
    letterSpacing: -1.9
  },
  heading: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: "800",
    letterSpacing: -1
  },
  title: {
    fontSize: 21,
    lineHeight: 26,
    fontWeight: "800",
    letterSpacing: -0.6
  },
  bodyStrong: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "700",
    letterSpacing: -0.3
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "500",
    letterSpacing: 0
  },
  label: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "700",
    letterSpacing: 0
  },
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "500",
    letterSpacing: 0
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    letterSpacing: 0
  }
} as const;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  section: 48,
  page: 64
} as const;

export const radius = {
  small: 12,
  control: 14,
  tile: 16,
  card: 18,
  sheet: 22,
  full: 999
} as const;

export const size = {
  touchTarget: 44,
  input: 52,
  button: 50,
  tabBar: 54,
  iconSmall: 20,
  icon: 24,
  pageMaxWidth: 1280
} as const;

export type ColorMode = keyof typeof colors;
export type ColorName = keyof (typeof colors)["light"];
export type CategoryName = keyof typeof categories;
