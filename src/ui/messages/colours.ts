// One look for each person of a group, in the light and in the dark. The user's own messages keep the colour of Nostru.
export const COLOURS = [
  { name: 'text-sky-700 dark:text-sky-300', bubble: 'bg-sky-100 dark:bg-sky-900/50', ring: 'ring-sky-500' },
  { name: 'text-orange-700 dark:text-orange-300', bubble: 'bg-orange-100 dark:bg-orange-900/40', ring: 'ring-orange-500' },
  { name: 'text-emerald-700 dark:text-emerald-300', bubble: 'bg-emerald-100 dark:bg-emerald-900/40', ring: 'ring-emerald-500' },
  { name: 'text-pink-700 dark:text-pink-300', bubble: 'bg-pink-100 dark:bg-pink-900/40', ring: 'ring-pink-500' },
  { name: 'text-yellow-700 dark:text-yellow-300', bubble: 'bg-yellow-100 dark:bg-yellow-900/40', ring: 'ring-yellow-500' },
  { name: 'text-indigo-700 dark:text-indigo-300', bubble: 'bg-indigo-100 dark:bg-indigo-900/50', ring: 'ring-indigo-500' },
  { name: 'text-teal-700 dark:text-teal-300', bubble: 'bg-teal-100 dark:bg-teal-900/50', ring: 'ring-teal-500' },
  { name: 'text-red-700 dark:text-red-300', bubble: 'bg-red-100 dark:bg-red-900/40', ring: 'ring-red-500' },
  { name: 'text-lime-700 dark:text-lime-300', bubble: 'bg-lime-100 dark:bg-lime-900/40', ring: 'ring-lime-500' },
  { name: 'text-stone-700 dark:text-stone-300', bubble: 'bg-stone-200 dark:bg-stone-700', ring: 'ring-stone-500' },
  { name: 'text-violet-700 dark:text-violet-300', bubble: 'bg-violet-100 dark:bg-violet-900/50', ring: 'ring-violet-500' },
] as const;

export type Colour = (typeof COLOURS)[number];
