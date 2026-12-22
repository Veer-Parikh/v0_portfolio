import localFont from "next/font/local"

/** Everything on the site. Display sizes use the condensed end of its width axis. */
export const sans = localFont({
  src: "../app/fonts/instrument-sans.woff2",
  weight: "400 700",
  declarations: [{ prop: "font-stretch", value: "75% 100%" }],
  variable: "--sans",
  fallback: ["system-ui", "sans-serif"],
})

/** Project names only, on screen and on the objects. */
export const serif = localFont({
  src: "../app/fonts/instrument-serif.woff2",
  weight: "400",
  variable: "--serif",
  fallback: ["Georgia", "serif"],
})
