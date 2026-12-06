import { useState } from "react";
import useLoad from "../../../Hooks/useLoad.js";
import { getAccounts, restoreAccount, suspendAccount } from "../../../services/adminService.js";

function matchesTab(account, tab) {
  if (tab === "players") return account.role === "PLAYER";
  if (tab === "owners") return account.role === "OWNER";
  if (tab === "suspended") return account.status === "suspended";
  return true;
}

export default function useUsersOwners({ tabs }) {
  const { data: accounts, error, reload } = useLoad(getAccounts);
  const [activeTab, setActiveTab] = useState(tabs[0].key);
  const [search, setSearch] = useState("");
  const [joined, setJoined] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState("");

  const term = search.trim().toLowerCase();
  const matches = (accounts ?? []).filter(
    (a) =>
      `${a.name} ${a.email} ${a.id} ${a.accountCode}`.toLowerCase().includes(term) &&
      (!joined || String(a.joinedAt).startsWith(joined)),
  );
  const visible = matches.filter((a) => matchesTab(a, activeTab));
  const count = (tab) => matches.filter((a) => matchesTab(a, tab)).length;

  async function changeStatus(account, action) {
    setBusyId(account.id);
    setActionError("");
    try {
      await action(account.id);
      reload();
    } catch (e) {
      setActionError(`${account.name}: ${e.message}`);
    } finally {
      setBusyId(null);
    }
  }

  return {
    accounts, error, reload,
    activeTab, setActiveTab,
    search, setSearch,
    joined, setJoined,
    visible, count,
    busyId, actionError,
    suspend: (a) => changeStatus(a, suspendAccount),
    restore: (a) => changeStatus(a, restoreAccount),
  };
}
