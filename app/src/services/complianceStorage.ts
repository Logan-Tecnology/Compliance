import { api } from "./api";

export interface ComplianceUploadedFile {
  key: string;
  url: string;
  proxyUrl: string;
  filename: string;
  size: number;
  contentType: string;
  folder: string;
  storage: string;
  uploadedAt: string;
}

export const complianceStorage = {
  async uploadFile(clientId: string, file: File, folder: string = "documents"): Promise<ComplianceUploadedFile> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", folder);

    const { data } = await api.post<{ success: boolean; data: ComplianceUploadedFile }>(
      `/compliance/${encodeURIComponent(clientId)}/upload`,
      formData,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      }
    );

    return data.data;
  },

  async listFiles(clientId: string, folder?: string): Promise<ComplianceUploadedFile[]> {
    const params = folder ? { folder } : {};
    const { data } = await api.get<{ success: boolean; data: ComplianceUploadedFile[] }>(
      `/compliance/${encodeURIComponent(clientId)}/files`,
      { params }
    );
    return data.data || [];
  },

  async deleteFile(clientId: string, key: string): Promise<boolean> {
    const { data } = await api.delete<{ success: boolean }>(
      `/compliance/${encodeURIComponent(clientId)}/file/${key}`
    );
    return data.success;
  },
};
