import { useState } from "react";
import { useAlert } from "../../../../Context/Alert/AlertContext.js";
import { updateProfile } from "../../../../services/profileService.js";
import { getSaveButtonProps } from "../saveButton.jsx";

function pickProfileFields(user) {
  return {
    name: user?.name ?? "",
    phone: user?.phone ?? "",
    email: user?.email ?? "",
  };
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone) {
  return /^\+?[0-9\s-]{10,15}$/.test(phone);
}

export default function useProfilePersonalInfoLogic({ user, updateUser }) {
  const { showAlert } = useAlert();

  const [form, setForm] = useState(pickProfileFields(user));
  const [savedForm, setSavedForm] = useState(pickProfileFields(user));
  const [saveStatus, setSaveStatus] = useState("idle");
  const [errorMessage, setErrorMessage] = useState("");

  const hasChanges = Object.keys(form).some((key) => form[key] !== savedForm[key]);
  const canSave = hasChanges;

  const buttonState =
    saveStatus === "saving" ? "saving"
    : errorMessage ? "error"
    : saveStatus === "saved" && !hasChanges ? "saved"
    : canSave ? "active"
    : "disabled";

  function updateField(patch) {
    setForm((prev) => ({ ...prev, ...patch }));
    setSaveStatus("idle");
    setErrorMessage("");
  }

  async function handleSave() {
    const trimmed = {
      ...form,
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
    };

    if (!trimmed.name || !trimmed.phone || !trimmed.email) {
      setErrorMessage("Full name, phone number and email can't be empty.");
      return;
    }

    if (!isValidPhone(trimmed.phone)) {
      setErrorMessage("Enter a valid phone number.");
      return;
    }

    if (!isValidEmail(trimmed.email)) {
      setErrorMessage("Enter a valid email address, like name@example.com.");
      return;
    }

    setSaveStatus("saving");
    try {
      const updatedUser = await updateProfile(user.id, trimmed);
      updateUser(updatedUser);
      setForm(trimmed);
      setSavedForm(trimmed);
      setSaveStatus("saved");
      showAlert("Profile updated successfully!", "success");
    } catch (error) {
      setSaveStatus("idle");
      setErrorMessage(error.message || "Couldn't save your changes. Try again.");
    }
  }

  const saveButton = getSaveButtonProps({
    state: buttonState,
    label: "Save changes",
    savedLabel: "Changes saved",
    onClick: handleSave,
  });

  return { form, errorMessage, updateField, saveButton };
}
