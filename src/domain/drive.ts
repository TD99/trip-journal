/** The folder's id out of a pasted Drive folder link, or null if it is not one. */
export function driveFolder(link: string | null | undefined) {
  return /^https:\/\/drive\.google\.com\/(?:drive\/(?:u\/\d+\/)?folders\/|open\?id=|embeddedfolderview\?id=)([\w-]{10,})/.exec(link?.trim() ?? '')?.[1] ?? null;
}
