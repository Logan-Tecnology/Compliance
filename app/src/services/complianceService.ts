import { api } from "./api";
import type { TenantData } from "@/types/compliance";

export interface ComplianceStateResponse {
  data: TenantData | null;
  updatedAt?: string;
}

export const complianceService = {
  async getState(clientId: string): Promise<ComplianceStateResponse> {
    const res = await api.get<{ success: boolean; data: ComplianceStateResponse }>(
      `/compliance/${clientId}/state`
    );
    return res.data.data;
  },

  async saveState(clientId: string, data: TenantData): Promise<ComplianceStateResponse> {
    const res = await api.put<{ success: boolean; data: ComplianceStateResponse }>(
      `/compliance/${clientId}/state`,
      { data }
    );
    return res.data.data;
  },

  async resetState(clientId: string): Promise<{ success: boolean; data?: TenantData }> {
    const res = await api.post<{ success: boolean; data: { success: boolean; data?: TenantData } }>(
      `/compliance/${clientId}/reset`
    );
    return res.data.data;
  },

  async sendInvite(clientId: string, payload: { email: string; full_name?: string; role?: string; deptIds?: string[] }): Promise<{ sent: boolean; user: { id: string; email: string; role: string } }> {
    const res = await api.post<{ success: boolean; data: { sent: boolean; user: { id: string; email: string; role: string } } }>(
      `/compliance/${clientId}/invite`,
      payload
    );
    return res.data.data;
  },

  async testEmail(clientId: string, to: string, customSmtp?: unknown): Promise<{ sent: boolean; messageId?: string }> {
    const res = await api.post<{ success: boolean; data: { sent: boolean; messageId?: string } }>(
      `/compliance/${clientId}/test-email`,
      { to, customSmtp }
    );
    return res.data.data;
  },
};
