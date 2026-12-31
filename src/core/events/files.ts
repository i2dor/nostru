// What a web address in a post leads to, told from how it ends. Someone can write an address of any length, so nothing
// here looks at the same letters more than once.
const LONGEST = 2000;
const PICTURE = /\.(?:jpe?g|png|gif|webp|avif|bmp|svg)$/i;
const VIDEO = /\.(?:mp4|webm|mov|m4v|ogv|avi)$/i;

export function fileKind(address: string): 'image' | 'video' | null {
  if (address.length > LONGEST) return null;
  try {
    const url = new URL(address);
    if (url.protocol !== 'https:') return null; // over http everyone on the way sees what is loaded
    const end = url.pathname.slice(-6);
    return VIDEO.test(end) ? 'video' : PICTURE.test(end) ? 'image' : null;
  } catch {
    return null;
  }
}

// Whether a text names a picture or a video
export function namesFile(content: string): boolean {
  for (const [address] of content.matchAll(/https:\/\/\S+/gi)) if (fileKind(address)) return true;
  return false;
}
