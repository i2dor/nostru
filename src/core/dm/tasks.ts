// Lists of things to do inside a note, written the way Markdown and most note apps write them: - [ ] and - [x]

const TASK = /^(\s*)[-*] \[([ xX])\](?: (.*))?$/;
const NEW = '- [ ] ';

export type Line = { text: string; done: boolean | null }; // null: an ordinary line

export const linesOf = (text: string): Line[] => text.split('\n').map(line => {
  const task = TASK.exec(line);
  return task ? { text: task[3] ?? '', done: task[2] !== ' ' } : { text: line, done: null };
});

export function countTasks(text: string): { done: number; all: number } {
  const tasks = linesOf(text).filter(line => line.done !== null);
  return { done: tasks.filter(line => line.done).length, all: tasks.length };
}

// `which`: the place of the task among the tasks, which stays the same when a link is taken out of the text to show it
export function tick(text: string, which: number): string {
  let seen = -1;
  return text.split('\n').map(line => {
    if (!TASK.test(line) || ++seen !== which) return line;
    return line.replace(/\[([ xX])\]/, (_, mark: string) => (mark === ' ' ? '[x]' : '[ ]'));
  }).join('\n');
}

// Every line that says something becomes a thing to do, or an ordinary line again when all of them already are
export function toggleTasks(text: string): string {
  const lines = text.split('\n');
  const filled = lines.filter(line => line.trim());
  if (!filled.length) return NEW;
  const allTasks = filled.every(line => TASK.test(line));
  return lines.map(line => {
    if (!line.trim()) return line;
    if (allTasks) return line.replace(TASK, (_all, _space, _mark, words?: string) => words ?? '');
    return TASK.test(line) ? line : `${NEW}${line.replace(/^\s*[-*•] /, '').trim()}`;
  }).join('\n');
}

// Enter inside such a list starts the next thing to do. On an empty one it ends the list. null: an ordinary Enter.
export function enterInTasks(text: string, caret: number): { text: string; caret: number } | null {
  const start = text.lastIndexOf('\n', caret - 1) + 1;
  const end = text.indexOf('\n', caret) === -1 ? text.length : text.indexOf('\n', caret);
  const task = TASK.exec(text.slice(start, end));
  if (!task || caret < start + task[1].length + 5) return null; // before the words
  if (!task[3]?.trim()) return { text: text.slice(0, start) + text.slice(end), caret: start };
  const next = `\n${task[1]}${NEW}`;
  return { text: text.slice(0, caret) + next + text.slice(caret).replace(/^ /, ''), caret: caret + next.length };
}

// Things to do that nobody wrote words for go away before the note is saved
export const withoutEmptyTasks = (text: string) => text.split('\n').filter(line => !/^\s*[-*] \[[ xX]\]\s*$/.test(line)).join('\n').trim();
