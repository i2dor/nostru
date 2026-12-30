const KINDS = { image: 'picture', video: 'video', audio: 'sound' } as const;
export const kindOf = (type: string): string => (type === 'image/gif' ? 'GIF' : KINDS[type.split('/')[0] as keyof typeof KINDS] ?? 'file');

// These open inside Nostru. Others, like a web page or a drawing that can hold a program, are only saved.
export const showsHere = (type: string) => /^(?:image\/(?:jpeg|png|gif|webp|avif)|video\/(?:mp4|webm|quicktime|ogg)|audio\/(?:mpeg|mp4|ogg|webm|wav|aac|flac|x-m4a|x-wav))$/.test(type);

export function sizeText(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
