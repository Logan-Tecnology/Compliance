import { api } from "./api";
import type { TenantData } from "@/types/compliance";

export interface ComplianceStateResponse {
  data: TenantData | null;
  version?: number;
  sectionHashes?: Record<string, string>;
  updatedAt?: string;
}

export interface CompliancePatchResponse {
  version: number;
  sectionHashes: Record<string, string>;
  updatedAt: string;
}

export interface ClientSmtpConfig {
  enabled: boolean;
  host: string;
  port: string;
  security: string;
  user: string;
  from: string;
  hasPassword: boolean;
}

export interface ClientSmtpSavePayload {
  enabled: boolean;
  host: string;
  port: string;
  security: string;
  user: string;
  password?: string;
  from: string;
}

export interface AuditLogItem {
  id: number;
  client_id: string | null;
  user_id: string | null;
  user_name: string | null;
  user_email: string | null;
  user_role: string | null;
  module: string;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  status: string;
  ip_address: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AuditLogPage {
  items: AuditLogItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  facets: {
    modules: string[];
    users: string[];
  };
}

export interface TrainingReviewItem {
  questionId: string;
  correct: boolean;
  correctOption?: number;
  explanation?: string;
}

export interface TrainingSubmitResponse {
  trainingTitle: string;
  score: number;
  passed: boolean;
  attempts: number;
  maxAttempts: number;
  completedAt: string | null;
  review: TrainingReviewItem[];
  version: number;
  sectionHashes: Record<string, string>;
  data: TenantData;
}

export const complianceService = {
  async getState(clientId: string): Promise<ComplianceStateResponse> {
    const res = await api.get<{ success: boolean; data: ComplianceStateResponse }>(
      `/compliance/${encodeURIComponent(clientId)}/state`
    );
    return res.data.data;
  },

  async saveState(clientId: string, data: TenantData, expectedVersion?: number | null): Promise<ComplianceStateResponse> {
    const payload: { data: TenantData; expectedVersion?: number } = { data };
    if (typeof expectedVersion === "number" && Number.isInteger(expectedVersion) && expectedVersion > 0) {
      payload.expectedVersion = expectedVersion;
    }
    const res = await api.put<{ success: boolean; data: ComplianceStateResponse }>(
      `/compliance/${encodeURIComponent(clientId)}/state`,
      payload
    );
    return res.data.data;
  },

  async patchState(
    clientId: string,
    patch: Record<string, unknown>,
    baseHashes?: Record<string, string> | null
  ): Promise<CompliancePatchResponse> {
    const res = await api.patch<{ success: boolean; data: CompliancePatchResponse }>(
      `/compliance/${encodeURIComponent(clientId)}/state`,
      { patch, baseHashes: baseHashes || undefined }
    );
    return res.data.data;
  },

  async acknowledgeDocument(
    clientId: string,
    docId: string
  ): Promise<{ acknowledged: boolean; alreadyRead: boolean; version: number; sectionHashes: Record<string, string>; data: TenantData }> {
    const res = await api.post<{
      success: boolean;
      data: { acknowledged: boolean; alreadyRead: boolean; version: number; sectionHashes: Record<string, string>; data: TenantData };
    }>(`/compliance/${encodeURIComponent(clientId)}/documents/${encodeURIComponent(docId)}/acknowledge`);
    return res.data.data;
  },

  async completeTask(
    clientId: string,
    taskId: string
  ): Promise<{ version: number; sectionHashes: Record<string, string>; data: TenantData }> {
    const res = await api.post<{
      success: boolean;
      data: { version: number; sectionHashes: Record<string, string>; data: TenantData };
    }>(`/compliance/${encodeURIComponent(clientId)}/tasks/${encodeURIComponent(taskId)}/complete`);
    return res.data.data;
  },

  async submitTraining(
    clientId: string,
    trainingId: string,
    answers: Record<string, number>
  ): Promise<TrainingSubmitResponse> {
    const res = await api.post<{ success: boolean; data: TrainingSubmitResponse }>(
      `/compliance/${encodeURIComponent(clientId)}/trainings/${encodeURIComponent(trainingId)}/submit`,
      { answers }
    );
    return res.data.data;
  },

  async deliverDelegation(
    clientId: string,
    delegationId: string,
    payload: {
      model?: string;
      description: string;
      attachmentName?: string;
      attachmentUrl?: string;
      attachmentKey?: string;
      attachmentSize?: number;
    }
  ): Promise<{ version: number; sectionHashes: Record<string, string>; data: TenantData }> {
    const res = await api.post<{
      success: boolean;
      data: { version: number; sectionHashes: Record<string, string>; data: TenantData };
    }>(`/compliance/${encodeURIComponent(clientId)}/delegations/${encodeURIComponent(delegationId)}/deliver`, payload);
    return res.data.data;
  },

  async resetState(clientId: string): Promise<{ success: boolean; data?: TenantData; version?: number; sectionHashes?: Record<string, string> }> {
    const res = await api.post<{ success: boolean; data: { success: boolean; data?: TenantData; version?: number; sectionHashes?: Record<string, string> } }>(
      `/compliance/${encodeURIComponent(clientId)}/reset`
    );
    return res.data.data;
  },

  async listAuditLogs(
    clientId: string,
    params: { module?: string; user_email?: string; from?: string; to?: string; q?: string; page?: number; page_size?: number } = {}
  ): Promise<AuditLogPage> {
    const res = await api.get<{ success: boolean; data: AuditLogPage }>(
      `/compliance/${encodeURIComponent(clientId)}/audit-logs`,
      { params }
    );
    return res.data.data;
  },

  async sendInvite(clientId: string, payload: { email: string; full_name?: string; role?: string; deptIds?: string[] }): Promise<{ sent: boolean; user: { id: string; email: string; role: string } }> {
    const res = await api.post<{ success: boolean; data: { sent: boolean; user: { id: string; email: string; role: string } } }>(
      `/compliance/${encodeURIComponent(clientId)}/invite`,
      payload
    );
    return res.data.data;
  },

  async updateClientUser(
    clientId: string,
    userId: string,
    payload: { full_name?: string; role?: string; is_active?: boolean; deptIds?: string[] }
  ): Promise<{ user: { id: string; full_name: string; email: string; role: string; is_active: boolean }; revokedSessions: number }> {
    const res = await api.patch<{
      success: boolean;
      data: { user: { id: string; full_name: string; email: string; role: string; is_active: boolean }; revokedSessions: number };
    }>(`/compliance/${encodeURIComponent(clientId)}/users/${encodeURIComponent(userId)}`, payload);
    return res.data.data;
  },

  async resendUserAccess(clientId: string, userId: string): Promise<{ sent: boolean; email: string }> {
    const res = await api.post<{ success: boolean; data: { sent: boolean; email: string } }>(
      `/compliance/${encodeURIComponent(clientId)}/users/${encodeURIComponent(userId)}/resend-access`
    );
    return res.data.data;
  },

  async getSmtpConfig(clientId: string): Promise<ClientSmtpConfig> {
    const res = await api.get<{ success: boolean; data: ClientSmtpConfig }>(
      `/compliance/${encodeURIComponent(clientId)}/smtp`
    );
    return res.data.data;
  },

  async saveSmtpConfig(clientId: string, payload: ClientSmtpSavePayload): Promise<ClientSmtpConfig> {
    const res = await api.put<{ success: boolean; data: ClientSmtpConfig }>(
      `/compliance/${encodeURIComponent(clientId)}/smtp`,
      payload
    );
    return res.data.data;
  },

  async testEmail(clientId: string, to: string, customSmtp?: unknown): Promise<{ sent: boolean; messageId?: string }> {
    const res = await api.post<{ success: boolean; data: { sent: boolean; messageId?: string } }>(
      `/compliance/${encodeURIComponent(clientId)}/test-email`,
      { to, customSmtp }
    );
    return res.data.data;
  },
};
