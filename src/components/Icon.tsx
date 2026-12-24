/** One drawn set for the whole table: 24-unit grid, one stroke weight, round ends. */
const PATHS = {
  sound: "M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8M19 5q7 7 0 14",
  mute: "M3 9h4l5-5v16l-5-5H3z M16 9l6 6m0-6-6 6",
  settings: "M4 7h9m5 0h2M4 17h2m5 0h9M15.5 4.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM8.5 14.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z",
  sword: "M4 20 19 5m-8 14-6-6m2.5 2.5L6 18l-1 3-2-2 3-1m3-4 9-11 4-1-1 4L10 15",
  book: "M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15M5 8l4 1m-4 3 4 1m6-4 4-1m-4 5 4-1",
  join: "M2 12h13m-5-5 5 5-5 5M6 8V3h15v18H6v-5",
  close: "M6 6l12 12M18 6 6 18",
  back: "M20 12H4m7-7-7 7 7 7",
  next: "M4 12h16m-7-7 7 7-7 7",
  down: "M5 9l7 7 7-7",
  check: "M4 13l5 5L20 6",
  half: "M4 12h16",
  target: "M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM12 2v6m0 8v6M2 12h6m8 0h6",
  crown: "M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6",
  pin: "M12 21q-7-7-7-11.5a7 7 0 0 1 14 0Q19 14 12 21zM12 7a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z",
  quest: "M6 3h12v18l-6-4-6 4zM9.5 8h5m-5 4h5",
  sheet: "M12 2l9 5v10l-9 5-9-5V7zM12 7.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM7.5 17.5q4.5-5 9 0",
  party: "M9 5a3.2 3.2 0 1 1 0 6.4A3.2 3.2 0 0 1 9 5zM2.5 20q0-6 6.5-6t6.5 6M16 5.2a3 3 0 0 1 0 6M18 14.4q3.5 1 3.5 5.6",
  host: "M4 20V9l8-6 8 6v11M4 20h16M9 20v-6h6v6",
  shield: "M12 3l8 3v6q0 6-8 9-8-3-8-9V6z",
  help: "M12 20Q3 14 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5Q21 14 12 20z",
  flask: "M9 3h6m-5 0v6l-5 9q-1 3 2 3h10q3 0 2-3l-5-9V3M7.5 15h9",
  spark: "M12 2q1 9 10 10-9 1-10 10-1-9-10-10 9-1 10-10z",
  brush: "M20 4 10 14m-2-1 3 3q0 5-8 5 3-2 2-4 0-4 3-4zM13 7l4 4",
  refresh: "M20 5v5h-5M4 19v-5h5M19 10a7.5 7.5 0 0 0-13-3M5 14a7.5 7.5 0 0 0 13 3",
  skip: "M4 5l8 7-8 7zM12 5l8 7-8 7z",
  alert: "M12 3l10 18H2zM12 9v6m0 3v.2",
  skull: "M12 3q8 0 8 8 0 4-3 5v4H7v-4q-3-1-3-5 0-8 8-8zM8.5 10v2m7-2v2M10.5 20v-3m3 3v-3",
  bag: "M5 8h14l1 13H4zM9 8V6a3 3 0 0 1 6 0v2",
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  mail: "M3 6h18v13H3zM3 7l9 7 9-7",
};
export type IconName = keyof typeof PATHS;

export default function Icon({ name }: { name: IconName }) {
  return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={PATHS[name]} /></svg>;
}
