import { api } from "./api";

export interface Client {
  id: string;
  nome: string;
  cnpj?: string;
}

export interface Contract {
  id: number;
  numero_contrato: string;
  tipo_servico: string;
  data_inicio?: string;
  status?: string;
}

export const clientService = {
  async listClients(): Promise<Client[]> {
    const { data } = await api.get<{ success: boolean; clients: Client[] }>("/clients");
    return data.clients || [];
  },
  async listContracts(clientId: string): Promise<Contract[]> {
    const { data } = await api.get<{ success: boolean; contracts: Contract[] }>(`/clients/${encodeURIComponent(clientId)}/contracts`);
    return data.contracts || [];
  },
};
