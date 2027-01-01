// Which colour each person of a group has. The same for everyone in it and on every device, since it comes from the keys
// alone, and no two people share one as long as there are enough.
export function coloursOf(people: string[], howMany: number): Map<string, number> {
  const taken = new Set<number>();
  const colours = new Map<string, number>();
  for (const person of [...new Set(people)].sort()) {
    if (taken.size >= howMany) taken.clear();
    let colour = parseInt(person.slice(0, 8), 16) % howMany || 0;
    while (taken.has(colour)) colour = (colour + 1) % howMany;
    taken.add(colour);
    colours.set(person, colour);
  }
  return colours;
}
