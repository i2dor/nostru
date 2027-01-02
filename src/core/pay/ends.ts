// A program on the computer can put another address into the clipboard. Nobody compares sixty letters, but the first and
// the last ones can be compared. Nothing for a name such as you@wallet.com, which is short enough to read.
const SHOWN = 6;
export function pasteCheck(text: string): string {
  const address = text.replace(/^[a-z]+:(?:\/\/)?/i, '');
  if (address.length < 25 || /^n(?:pub|profile)1/.test(address) || /[@/\s]/.test(address)) return '';
  return `Copied. Where you paste it, it has to begin with ${address.slice(0, SHOWN)} and end with ${address.slice(-SHOWN)}.`;
}
