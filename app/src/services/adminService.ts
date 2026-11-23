import { api } from "./api";
import type { Client } from "./clientService";

export interface AccessUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
  position?: string;
  is_active?: boolean;
  clients?: string[];
}

export const adminService = {
  async listClients(): Promise<Client[]> {
    const { data } = await api.get<{ success: boolean; clients: Client[] }>("/admin/clients");
    return data.clients || [];
  },
  async createClient(payload: { nome: string; cnpj?: string }): Promise<Client> {
    const { data } = await api.post<{ success: boolean; client: Client }>("/admin/clients", payload);
    return data.client;
  },
  async updateClient(clientId: string, payload: { nome: string; cnpj?: string }): Promise<Client> {
    const { data } = await api.patch<{ success: boolean; client: Client }>(`/admin/clients/${encodeURIComponent(clientId)}`, payload);
    return data.client;
  },
  async listUsers(clientId?: string): Promise<AccessUser[]> {
    const { data } = await api.get<{ success: boolean; users: AccessUser[] }>("/admin/users", {
      params: clientId ? { client_id: clientId } : {},
    });
    return data.users || [];
  },
  async createUser(payload: { full_name: string; email: string; password: string; role: string; client_id?: string; position?: string }): Promise<AccessUser> {
    const { data } = await api.post<{ success: boolean; user: AccessUser }>("/admin/users", payload);
    return data.user;
  },
  async updateUser(userId: string, payload: { full_name?: string; role?: string; position?: string; is_active?: boolean }): Promise<{ user: AccessUser; revokedSessions: number }> {
    const { data } = await api.patch<{ success: boolean; user: AccessUser; revokedSessions: number }>(`/admin/users/${encodeURIComponent(userId)}`, payload);
    return { user: data.user, revokedSessions: data.revokedSessions || 0 };
  },
  async revokeUserSessions(userId: string): Promise<{ revokedSessions: number }> {
    const { data } = await api.post<{ success: boolean; revokedSessions: number }>(`/admin/users/${encodeURIComponent(userId)}/revoke-sessions`);
    return { revokedSessions: data.revokedSessions || 0 };
  },
  async linkUserToClient(userId: string, clientId: string): Promise<void> {
    await api.post(`/admin/users/${encodeURIComponent(userId)}/clients/${encodeURIComponent(clientId)}`);
  },
  async unlinkUserFromClient(userId: string, clientId: string): Promise<void> {
    await api.delete(`/admin/users/${encodeURIComponent(userId)}/clients/${encodeURIComponent(clientId)}`);
  },
};
