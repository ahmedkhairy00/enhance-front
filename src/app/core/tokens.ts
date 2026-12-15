// GENERATED FILE - edit design-tokens.json and run `npm run tokens`
export const tokens = {
  "$meta": {
    "name": "Enhance design tokens",
    "version": "1.2.0",
    "source": "Figma Make prototype review, 2026-12-07",
    "note": "Display face switched to Cormorant Garamond with Amiri for Arabic headlines, both self hosted."
  },
  "color": {
    "palette": {
      "ink": {
        "600": "#23262E",
        "700": "#1A1D24",
        "800": "#12141A",
        "900": "#08090C"
      },
      "cream": {
        "50": "#FBF8F2",
        "100": "#F4EFE6",
        "200": "#E9E1D3",
        "300": "#D8CCB8"
      },
      "gold": {
        "400": "#D8AE5C",
        "500": "#C4973A",
        "600": "#A87E2B"
      },
      "neutral": {
        "500": "#6B7078",
        "600": "#4A4F57"
      },
      "green": {
        "500": "#3F7A5A"
      },
      "red": {
        "500": "#A8452F"
      },
      "whatsapp": {
        "500": "#25D366"
      }
    },
    "semantic": {
      "surface": {
        "page": "#08090C",
        "raised": "#12141A",
        "light": "#F4EFE6",
        "lightRaised": "#FBF8F2",
        "header": "rgba(8, 9, 12, 0.92)"
      },
      "text": {
        "onDark": "#F4EFE6",
        "onDarkMuted": "#B9B4A8",
        "onLight": "#14161A",
        "onLightMuted": "#5A5F68",
        "accent": "#C4973A",
        "accentOnLight": "#7A5B14",
        "onRaised": "#F4EFE6",
        "onRaisedMuted": "#B9B4A8"
      },
      "border": {
        "onDark": "rgba(244,239,230,0.16)",
        "onLight": "#DED5C6"
      },
      "action": {
        "primary": "#C4973A",
        "primaryHover": "#D8AE5C",
        "onPrimary": "#08090C",
        "ghost": "rgba(244,239,230,0.08)"
      },
      "feedback": {
        "success": "#3F7A5A",
        "danger": "#A8452F",
        "dangerSoft": "rgba(168,69,47,0.12)",
        "dangerOnDark": "#E08A75",
        "successOnLight": "#2F6B4A",
        "successOnDark": "#8FC7A8"
      }
    }
  },
  "font": {
    "family": {
      "display": "'Fraunces', 'Cormorant Garamond', 'Times New Roman', serif",
      "body": "'DM Sans', 'Segoe UI', system-ui, sans-serif",
      "mono": "'DM Mono', ui-monospace, monospace",
      "arabic": "'IBM Plex Sans Arabic', 'Segoe UI', sans-serif",
      "displayArabic": "'Amiri', 'Cormorant Garamond', serif"
    },
    "weight": {
      "regular": 400,
      "medium": 500,
      "semibold": 600,
      "light": 300,
      "display": 300
    },
    "scale": {
      "displayXl": {
        "size": "clamp(2.75rem, 1.7rem + 4.6vw, 5.375rem)",
        "lineHeight": 1.04,
        "tracking": "-0.02em",
        "family": "display"
      },
      "display": {
        "size": "clamp(2.25rem, 1.4rem + 3vw, 3.25rem)",
        "lineHeight": 1.08,
        "tracking": "-0.015em",
        "family": "display"
      },
      "h1": {
        "size": "clamp(1.875rem, 1.3rem + 2.3vw, 3.0625rem)",
        "lineHeight": 1.12,
        "tracking": "-0.01em",
        "family": "display"
      },
      "h2": {
        "size": "clamp(1.5rem, 1.2rem + 1.2vw, 1.875rem)",
        "lineHeight": 1.2,
        "tracking": "-0.005em",
        "family": "display"
      },
      "h3": {
        "size": "clamp(1.125rem, 0.96rem + 0.32vw, 1.4375rem)",
        "lineHeight": 1.3,
        "tracking": "0",
        "family": "body"
      },
      "bodyLg": {
        "size": "1.125rem",
        "lineHeight": 1.65,
        "tracking": "0",
        "family": "body"
      },
      "body": {
        "size": "1rem",
        "lineHeight": 1.65,
        "tracking": "0",
        "family": "body"
      },
      "small": {
        "size": "0.875rem",
        "lineHeight": 1.55,
        "tracking": "0",
        "family": "body"
      },
      "caption": {
        "size": "0.75rem",
        "lineHeight": 1.4,
        "tracking": "0.18em",
        "family": "mono"
      }
    }
  },
  "space": {
    "0": "0",
    "1": "4px",
    "2": "8px",
    "3": "12px",
    "4": "16px",
    "6": "clamp(1.125rem, 0.81rem + 0.77vw, 1.875rem)",
    "8": "clamp(1.5rem, 1.08rem + 1.03vw, 2.5rem)",
    "12": "clamp(2.25rem, 1.61rem + 1.54vw, 3.75rem)",
    "16": "clamp(3rem, 2.16rem + 2.05vw, 5rem)",
    "24": "clamp(4.5rem, 3.23rem + 3.08vw, 7.5rem)"
  },
  "size": {
    "container": "clamp(1240px, 86.11vw, 1440px)",
    "containerNarrow": "clamp(680px, 52.8vw, 840px)",
    "touchTarget": "44px",
    "headerHeight": "76px"
  },
  "radius": {
    "none": "0",
    "sm": "2px",
    "md": "4px"
  },
  "border": {
    "width": {
      "hairline": "1px",
      "strong": "2px"
    }
  },
  "shadow": {
    "raised": "0 18px 40px rgba(8,9,12,0.16)",
    "card": "0 1px 0 rgba(8,9,12,0.06)",
    "float": "0 6px 20px rgba(8,9,12,0.35)"
  },
  "motion": {
    "fast": "120ms",
    "base": "200ms",
    "slow": "320ms",
    "ease": "cubic-bezier(0.22, 0.61, 0.36, 1)"
  },
  "z": {
    "base": "0",
    "header": "100",
    "overlay": "200",
    "toast": "300"
  },
  "breakpoint": {
    "sm": "480px",
    "md": "768px",
    "lg": "1024px",
    "xl": "1280px"
  },
  "theme": {
    "light": {
      "surface": {
        "page": "#FBF8F2",
        "raised": "#FFFFFF",
        "header": "rgba(251, 248, 242, 0.94)"
      },
      "text": {
        "onDark": "#14161A",
        "onDarkMuted": "#5A5F68",
        "accent": "#7A5B14",
        "onRaised": "#14161A",
        "onRaisedMuted": "#5A5F68"
      },
      "border": {
        "onDark": "rgba(20,22,26,0.14)"
      },
      "action": {
        "ghost": "rgba(20,22,26,0.05)"
      },
      "feedback": {
        "success": "#2F6B4A",
        "danger": "#A8452F",
        "successOnDark": "#2F6B4A",
        "dangerOnDark": "#A8452F"
      }
    },
    "dark": {
      "surface": {
        "page": "#08090C",
        "raised": "#12141A",
        "header": "rgba(8, 9, 12, 0.92)"
      },
      "text": {
        "onDark": "#F4EFE6",
        "onDarkMuted": "#B9B4A8",
        "accent": "#C4973A",
        "onRaised": "#F4EFE6",
        "onRaisedMuted": "#B9B4A8"
      },
      "border": {
        "onDark": "rgba(244,239,230,0.16)"
      },
      "action": {
        "ghost": "rgba(244,239,230,0.08)"
      },
      "feedback": {
        "success": "#8FC7A8",
        "danger": "#E08A75",
        "successOnDark": "#8FC7A8",
        "dangerOnDark": "#E08A75"
      }
    }
  },
  "console": {
    "railWidth": "13rem",
    "topHeight": "3rem",
    "rowHeight": "2rem",
    "cellPad": "0.375rem 0.625rem",
    "railItem": "0.5rem 0.75rem",
    "panelPad": "1.25rem",
    "figureSize": "1.25rem",
    "labelSize": "0.6875rem",
    "labelTracking": "0.08em",
    "gap": "1rem"
  }
} as const;

export const breakpoints = {
  "sm": "480px",
  "md": "768px",
  "lg": "1024px",
  "xl": "1280px"
} as const;
