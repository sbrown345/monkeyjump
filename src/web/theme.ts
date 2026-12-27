// mj's own look. An app's page can replace the background and accent in its web.json.
export const COLORS = {
  night: "#0f172a", panel: "#18223a", well: "#0a101f", hollow: "#212d49", line: "#22304d", edge: "#4a5a7c",
  text: "#e8edf6", quiet: "#97a5bd", slime: "#a6e22e",
};

export const colorVariables = Object.entries(COLORS).map(([name, color]) => `--${name}: ${color};`).join(" ");

const { night, slime } = COLORS;
/** The mascot, around 0,0 and 28 by 21.5. */
export const SLIME_SHAPES = [
  `<path d="M-14 5C-14 -7 -8 -11.5 0 -11.5S14 -7 14 5C14 11.5 -14 11.5 -14 5Z" fill="${slime}"/>`,
  '<circle cx="-4.5" cy="-1.5" r="4.2" fill="#fff"/>',
  '<circle cx="6" cy="-1.5" r="4.2" fill="#fff"/>',
  `<circle cx="-3.5" cy="-1" r="2.3" fill="${night}"/>`,
  `<circle cx="7" cy="-1" r="2.3" fill="${night}"/>`,
];
