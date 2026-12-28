/** The vocals slider, from what the listener sets to what is played. */

/**
 * From slider (0 to 1) to volume. Ears hear volume in proportions, so a plain
 * scale squeezes all the soft levels into its first few percent. With this,
 * 20 to 40% is a backing voice and 100% is still the song as it is. The phone
 * app does the same.
 */
export const loudness = (slider: number) =>
  Math.min(1, Math.max(0, slider)) ** 2;

/** Two recordings that can't be blended switch over halfway in volume. */
export const SWITCH_PERCENT = Math.ceil(Math.SQRT1_2 * 100);

/** "35%", what every vocals slider shows. */
export const percentLabel = (slider: number) => `${Math.round(slider * 100)}%`;

/** Why a slider on this song doesn't change anything gradually. */
export const NO_BLEND_NOTE = `This song's version without vocals is a different recording, so its vocals can't be turned down gradually: they're off up to ${SWITCH_PERCENT - 1}% and fully on from ${SWITCH_PERCENT}%.`;

/**
 * How loud to play the song and its instrumental. The song at `v` plus the
 * instrumental at `1 - v` is exactly the music with the vocals at `v`.
 */
export function mixGains(
  slider: number,
  { blend = true, gain = 1 }: { blend?: boolean; gain?: number } = {},
) {
  const v = loudness(slider);
  // Recordings that don't line up would sound like an echo together.
  const song = blend ? v : Math.round(slider * 100) >= SWITCH_PERCENT ? 1 : 0;
  return { song, instrumental: (1 - song) * gain };
}
