import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { clientService, type Client, type Contract } from "@/services/clientService";

interface ActiveClientContextValue {
  clients: Client[];
  selectedClient: Client | null;
  selectedClientId: string | null;
  setSelectedClientId: (id: string) => void;
  contracts: Contract[];
  selectedContract: Contract | null;
  selectedContractId: number | null;
  setSelectedContractId: (id: number | null) => void;
  isLoading: boolean;
}

const ActiveClientContext = createContext<ActiveClientContextValue | undefined>(undefined);
const STORAGE_KEY = "compliance-selected-client";

export function ActiveClientProvider({ children }: { children: ReactNode }) {
  const [selectedClientId, setSelectedClientIdState] = useState<string | null>(() => localStorage.getItem(STORAGE_KEY));
  const [selectedContractId, setSelectedContractId] = useState<number | null>(null);

  const clientsQuery = useQuery({
    queryKey: ["compliance-clients"],
    queryFn: () => clientService.listClients(),
  });

  const clients = useMemo(() => clientsQuery.data ?? [], [clientsQuery.data]);

  const selectedClient = useMemo(() => {
    if (!clients.length) return null;
    return clients.find((client) => client.id === selectedClientId) ?? clients[0];
  }, [clients, selectedClientId]);

  useEffect(() => {
    if (selectedClient && selectedClient.id !== selectedClientId) {
      setSelectedClientIdState(selectedClient.id);
      localStorage.setItem(STORAGE_KEY, selectedClient.id);
    }
  }, [selectedClient, selectedClientId]);

  const contractsQuery = useQuery({
    queryKey: ["compliance-contracts", selectedClient?.id],
    queryFn: () => clientService.listContracts(selectedClient!.id),
    enabled: Boolean(selectedClient?.id),
  });

  const contracts = useMemo(() => contractsQuery.data ?? [], [contractsQuery.data]);

  const selectedContract = useMemo(() => {
    if (!contracts.length) return null;
    return contracts.find((contract) => contract.id === selectedContractId) ?? contracts[0];
  }, [contracts, selectedContractId]);

  useEffect(() => {
    if (selectedContract && selectedContract.id !== selectedContractId) {
      setSelectedContractId(selectedContract.id);
    }
  }, [selectedContract, selectedContractId]);

  function setSelectedClientId(id: string) {
    setSelectedClientIdState(id);
    setSelectedContractId(null);
    localStorage.setItem(STORAGE_KEY, id);
  }

  return (
    <ActiveClientContext.Provider value={{
      clients,
      selectedClient,
      selectedClientId: selectedClient?.id ?? null,
      setSelectedClientId,
      contracts,
      selectedContract,
      selectedContractId: selectedContract?.id ?? null,
      setSelectedContractId,
      isLoading: clientsQuery.isLoading || contractsQuery.isLoading,
    }}>
      {children}
    </ActiveClientContext.Provider>
  );
}

export function useActiveClient() {
  const ctx = useContext(ActiveClientContext);
  if (!ctx) throw new Error("useActiveClient deve ser usado dentro de ActiveClientProvider");
  return ctx;
}
