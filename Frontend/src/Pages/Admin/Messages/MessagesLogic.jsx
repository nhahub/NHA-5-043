import { useState } from "react";
import useLoad from "../../../Hooks/useLoad.js";
import { deleteMessage, getMessages, setMessageStatus } from "../../../services/adminService.js";

export default function useMessages({ tabs }) {
  const { data: messages, error, reload } = useLoad(getMessages);
  const [activeTab, setActiveTab] = useState(tabs[0].key);
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState("");

  const term = search.trim().toLowerCase();
  const matches = (messages ?? []).filter((m) =>
    `${m.name} ${m.phone} ${m.email ?? ""} ${m.message}`.toLowerCase().includes(term),
  );
  const inTab = (m, tab) => tab === "all" || m.status === tab;
  const visible = matches.filter((m) => inTab(m, activeTab));
  const count = (tab) => matches.filter((m) => inTab(m, tab)).length;

  async function run(message, action) {
    setBusyId(message.id);
    setActionError("");
    try {
      await action();
      reload();
    } catch (e) {
      setActionError(`#${message.id}: ${e.message}`);
    } finally {
      setBusyId(null);
    }
  }

  function toggleOpen(message) {
    const opening = openId !== message.id;
    setOpenId(opening ? message.id : null);
    if (opening && message.status === "new") run(message, () => setMessageStatus(message.id, "read"));
  }

  return {
    messages, error, reload,
    activeTab, setActiveTab,
    search, setSearch,
    visible, count,
    openId, toggleOpen,
    busyId, actionError,
    setStatus: (m, status) => run(m, () => setMessageStatus(m.id, status)),
    remove: (m) => {
      if (window.confirm(`Delete the message from ${m.name}? This can't be undone.`)) {
        run(m, () => deleteMessage(m.id));
      }
    },
  };
}
