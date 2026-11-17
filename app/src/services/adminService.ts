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
};
