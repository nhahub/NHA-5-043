import { useCallback, useState } from "react";
import useLoad from "../../../Hooks/useLoad.js";
import { approveStadium, getStadium, getStadiums, rejectStadium } from "../../../services/adminService.js";

export default function useStadiumApprovals({ tabs }) {
  const { data: stadiums, error, reload } = useLoad(getStadiums);
  const [activeTab, setActiveTab] = useState(tabs[0].key);
  const [search, setSearch] = useState("");
  const [pickedId, setPickedId] = useState(null);
  const [checked, setChecked] = useState([]);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const term = search.trim().toLowerCase();
  const matches = (stadiums ?? []).filter((s) =>
    `${s.name} ${s.owner.name} ${s.city} ${s.neighborhood}`.toLowerCase().includes(term),
  );
  const visible = matches.filter((s) => s.status === activeTab);
  const count = (status) => matches.filter((s) => s.status === status).length;

  const selectedId = pickedId ?? visible[0]?.id ?? null;
  const loadSelected = useCallback(() => (selectedId ? getStadium(selectedId) : Promise.resolve(null)), [selectedId]);
  const { data: selected, error: selectedError, reload: reloadSelected } = useLoad(loadSelected);

  function selectStadium(id) {
    setPickedId(id);
    setChecked([]);
    setRejecting(false);
    setReason("");
    setActionError("");
  }

  function changeTab(tab) {
    setActiveTab(tab);
    setPickedId(null);
    setRejecting(false);
  }

  function toggleCheck(index) {
    setChecked((list) => (list.includes(index) ? list.filter((i) => i !== index) : [...list, index]));
  }

  async function run(action) {
    setBusy(true);
    setActionError("");
    try {
      await action();
      setRejecting(false);
      setReason("");
      reload();
      reloadSelected();
    } catch (e) {
      setActionError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const approve = () => run(() => approveStadium(selected.id));

  function confirmReject() {
    if (reason.trim().length < 5) return setActionError("Write a reason of at least 5 characters.");
    run(() => rejectStadium(selected.id, reason.trim()));
  }

  return {
    stadiums, error, reload,
    activeTab, changeTab,
    search, setSearch,
    rejecting, setRejecting,
    reason, setReason,
    busy, actionError,
    selectedId,
    selected: selected?.id === selectedId ? selected : null,
    selectedError, reloadSelected,
    visible, count, checked,
    selectStadium, toggleCheck, approve, confirmReject,
  };
}
