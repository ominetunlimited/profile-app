/**
 * Default covers. Every account starts with one of the three PROFILE covers, chosen
 * deterministically from the account's key so it stays the same on every device and
 * visit. Standard cover size is 1584 x 396 (4:1); uploads are centre-cropped to match.
 */
export const DEFAULT_COVERS = [
  '/brand/profile/covers/cover-prism.svg',
  '/brand/profile/covers/cover-horizon.svg',
  '/brand/profile/covers/cover-studio.svg',
] as const

export function defaultCoverFor(seed: string | undefined | null): string {
  const key = (seed ?? '').trim().toLowerCase()
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0
  return DEFAULT_COVERS[h % DEFAULT_COVERS.length]
}
