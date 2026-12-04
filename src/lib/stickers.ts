/**
 * The sticker the nephew earns with each mission, shown when Tonton Toto
 * approves it and kept in his collection. A mission always gives the same
 * one; after 30 missions they come round again.
 */
const STICKERS = [
  "🦖", "🚀", "🐙", "🦄", "🐉", "🦊", "🐢", "🦁", "🐼", "🦈",
  "🦉", "🐝", "🦋", "🐬", "🦜", "🌋", "🪐", "⚡", "🌈", "🍕",
  "🎸", "🏎️", "🛸", "🧲", "🔭", "🧪", "🎨", "🏰", "⚽", "🤖",
];

export function stickerFor(missionId: number): string {
  const index = (missionId - 1) % STICKERS.length;
  return STICKERS[index < 0 ? index + STICKERS.length : index];
}
