const COMPACT_OUTPUT_WIDTH_PX = 560;
const MOBILE_PREVIEW_WIDTH_PX = 402;

export function getCompactOutputColumns(forceMobile = false): number | null {
  const output = globalThis.document?.getElementById('main_text_output_msg_wrapper');
  const viewportWidth = globalThis.window?.innerWidth || Infinity;
  const width = Math.min(output?.clientWidth || Infinity, viewportWidth, forceMobile ? MOBILE_PREVIEW_WIDTH_PX : Infinity);
  if (width > COMPACT_OUTPUT_WIDTH_PX) return null;

  const style = output ? window.getComputedStyle(output) : undefined;
  const fontSize = (style && parseFloat(style.fontSize)) || 16;
  const padding = style ? parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) : 16;
  // Allow a little extra width per character for the monospace font and action glyphs.
  const columns = Math.floor((width - padding) / (fontSize * 0.65));
  const timestampColumns = output?.classList.contains('output-show-timestamps') ? 11 : 0;
  const typeColumns = output?.classList.contains('output-show-message-types') ? 13 : 0;
  return Math.max(16, columns - timestampColumns - typeColumns);
}
