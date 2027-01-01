// What was begun in a conversation and not sent. Only in memory, for as long as Nostru is open.
const begun = new Map<string, string>();

export const unsentIn = (me: string, room: string): string => begun.get(`${me} ${room}`) ?? '';

export function keepUnsent(me: string, room: string, text: string): void {
  if (text.trim()) begun.set(`${me} ${room}`, text);
  else begun.delete(`${me} ${room}`);
}
