const paths = {
  arrow: "M4 12h16m-7-7 7 7-7 7",
  key: "M14 13a5.5 5.5 0 1 0-3-3l-9 9v3h4v-3h3v-3h2z M17 7h.1",
  plus: "M5 12h14M12 5v14",
  down: "m6 9 6 6 6-6",
  link: "M6 18 18 6M6 6h12v12",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  stack: "m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  compare: "M3 7h17l-4-4M21 17H4l4 4",
  database: "M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0",
  check: "m4 12 5 5L20 6",
};

export default function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
