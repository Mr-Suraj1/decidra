const paths = {
  menu: "M3 5h18v14H3zM9 5v14",
  close: "M6 6l12 12M6 18 18 6",
  trash: "M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  copy: "M9 9h12v12H9zM15 6V3H3v12h3",
  share: "M12 15V3m-5 5 5-5 5 5M4 12v9h16v-9",
  up: "M12 20V4m-7 7 7-7 7 7",
  pause: "M8 5v14M16 5v14",
  play: "M6 4v16l13-8z",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  moon: "M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10Z",
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",
  draft: "M13 3H5v18h14v-9M9 15l1-4 9-9 3 3-9 9-4 1Z",
  verify: "M12 2 3 6v5q0 7 9 11 9-4 9-11V6L12 2Zm-4 9 3 3 5-5",
  plus: "M5 12h14M12 5v14",
  down: "m6 9 6 6 6-6",
  link: "M6 18 18 6M6 6h12v12",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  stack: "m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  compare: "M3 7h17l-4-4M21 17H4l4 4",
  database: "M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0",
  risk: "M12 3 2 21h20L12 3Zm0 7v4m0 3v.2",
  check: "m4 12 5 5L20 6",
};

export default function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg className={name} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
