import localFont from "next/font/local";
import Landing from "../components/Landing";

const pixel = localFont({ src: "./fonts/files/GeistPixel-Square.woff2" });

export default function Page() {
  return <Landing pixel={pixel.className} />;
}
