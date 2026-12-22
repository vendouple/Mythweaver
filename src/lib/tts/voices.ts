/** API voice IDs are opaque strings, never filenames or filesystem paths. */
export function isValidVoiceId(id: string): boolean {
  return typeof id === "string" && id.length > 0 && id.length <= 128 && !/[\x00-\x1f/\\]/.test(id);
}
