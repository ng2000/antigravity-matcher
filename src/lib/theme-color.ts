/** The browser bar in each theme. */
export const THEME_COLOR = { light: "#3d0f2f", dark: "#140d16" };

/**
 * A theme chosen in Sutra overrides the phone's own. The first theme-colour tag that applies wins,
 * so the choice goes in front of the pair that follows the phone. `null` hands back to them.
 */
export function paintThemeColor(theme: string | null) {
  let tag = document.querySelector<HTMLMetaElement>("meta[data-chosen-theme]");
  if (theme !== "light" && theme !== "dark") return tag?.remove();
  if (!tag) {
    tag = document.createElement("meta");
    tag.name = "theme-color";
    tag.dataset.chosenTheme = "";
    document.head.prepend(tag);
  }
  tag.content = THEME_COLOR[theme];
}
