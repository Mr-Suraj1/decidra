import pdfMake from "pdfmake/build/pdfmake";
import fonts from "pdfmake/build/vfs_fonts";
import type { DecisionBrief } from "../lib/research/models";
import { sections, sourceLink } from "./exports";

pdfMake.addVirtualFileSystem(fonts);

export function pdfDefinition(brief: DecisionBrief, reviewed: boolean) {
  const heading = (text: string) => ({
    text, fontSize: 14, bold: true, color: "#9A3412", margin: [0, 14, 0, 5], headlineLevel: 1,
  });
  const content: object[] = [
    { text: "DECIDRA   /   DECISION BRIEF", fontSize: 9, color: "#9A3412", bold: true },
    { text: brief.question, fontSize: 21, bold: true, margin: [0, 6, 0, 4] },
  ];
  for (const section of sections(brief, reviewed)) {
    content.push(heading(section.heading));
    if (section.text) content.push({ text: section.text, margin: [0, 0, 0, 4] });
    if (section.items.length) content.push({ ul: section.items.map(text => ({ text, margin: [0, 0, 0, 4] })) });
  }
  content.push(heading("Sources"));
  brief.sources.forEach((source, i) => {
    const link = sourceLink(source.url);
    content.push({ stack: [
      { text: `${i + 1}. [${source.id}] ${source.title}`, bold: true },
      { text: source.url, link, color: "#9A3412", fontSize: 9 },
    ], margin: [0, 3, 0, 6], unbreakable: true });
  });
  return {
    content, pageSize: "A4", pageMargins: [48, 48, 48, 52],
    defaultStyle: { fontSize: 11, color: "#1C1917", lineHeight: 1.25 },
    footer: (page: number, pages: number) => ({
      text: `Decidra    /    ${page} of ${pages}`, alignment: "right", margin: [0, 12, 48, 0], fontSize: 9,
    }),
    info: { title: brief.question, author: "Decidra" },
  };
}

export function pdf(brief: DecisionBrief, reviewed: boolean) {
  return pdfMake.createPdf(pdfDefinition(brief, reviewed)).getBlob();
}
