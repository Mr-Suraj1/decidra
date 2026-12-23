declare module "pdfmake/build/pdfmake" {
  const engine: {
    addVirtualFileSystem(files: Record<string, string>): void;
    createPdf(definition: { content: object[]; [key: string]: unknown }): {
      getBlob(): Promise<Blob>;
    };
  };
  export default engine;
}

declare module "pdfmake/build/vfs_fonts" {
  const fonts: Record<string, string>;
  export default fonts;
}
