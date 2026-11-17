import { api } from "./api";

export interface ConvertResult {
  success: boolean;
  filename: string;
  size: number;
  markdown: string;
}

export interface ExtractResult {
  success: boolean;
  status: "ok" | "truncated" | "failed" | "unsupported";
  kind: "image" | "spreadsheet" | "document" | "text" | "unsupported";
  text: string;
  documentId?: string;
  chars?: number;
  chunks?: number;
  error?: string | null;
}

export const documentService = {
  async convertFile(file: File): Promise<ConvertResult> {
    const form = new FormData();
    form.append("file", file);
    const { data } = await api.post<ConvertResult>("/documents/convert", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },
  async convertPdf(file: File): Promise<ConvertResult> { return this.convertFile(file); },
  async extractFromStorage(payload: {
    key: string;
    filename: string;
    contentType?: string;
    size?: number;
    clientId: string;
    contractId?: number | null;
    source?: "entradas_base" | "entradas_escopo";
  }): Promise<ExtractResult> {
    const { data } = await api.post<ExtractResult>("/documents/extract", payload);
    return data;
  },

  async deleteExtracted(documentId: string, clientId: string, contractId?: number | null): Promise<void> {
    await api.delete(`/documents/${encodeURIComponent(documentId)}`, {
      params: { clientId, contractId: contractId ?? undefined },
    });
  },
};
