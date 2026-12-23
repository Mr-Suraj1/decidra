import { Document, ExternalHyperlink, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import type { DecisionBrief } from "../lib/research/models";
import { sections, sourceLink } from "./exports";

export function word(brief: DecisionBrief, reviewed: boolean) {
  const heading = (text: string) => new Paragraph({
    text, heading: HeadingLevel.HEADING_1, keepNext: true, spacing: { before: 260, after: 100 },
  });
  const children = [new Paragraph({ text: brief.question, heading: HeadingLevel.TITLE })];
  for (const section of sections(brief, reviewed)) {
    children.push(heading(section.heading));
    if (section.text) children.push(new Paragraph(section.text));
    for (const text of section.items) {
      children.push(new Paragraph({ text, bullet: { level: 0 }, spacing: { before: 80 } }));
    }
  }
  children.push(heading("Sources"));
  brief.sources.forEach((source, i) => {
    children.push(new Paragraph({
      text: `${i + 1}. [${source.id}] ${source.title}`, spacing: { before: 140 }, keepNext: true,
    }), new Paragraph({ children: [new ExternalHyperlink({
      link: sourceLink(source.url), children: [new TextRun({ text: source.url, style: "Hyperlink" })],
    })] }));
  });
  return Packer.toBlob(new Document({
    title: brief.question, creator: "Decidra", sections: [{ children }],
  }));
}
