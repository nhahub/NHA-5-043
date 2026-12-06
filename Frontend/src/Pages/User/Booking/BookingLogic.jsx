import { useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../../Context/Auth/AuthContext.js";
import { useBookings } from "../../../Context/Booking/BookingContext.js";
import { useAlert } from "../../../Context/Alert/AlertContext.js";
import useStadiumDetails from "../../../Hooks/UseStadiumDetails.jsx";
import { calculatePayment } from "../../../utils/bookingUtils.js";

export const MAX_RECEIPT_MB = 10;
const ACCEPTED_TYPES = ["image/jpeg", "image/png"];

export default function useBookingLogic() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addBooking } = useBookings();
  const { showAlert } = useAlert();
  const [searchParams] = useSearchParams();

  const stadiumId = searchParams.get("stadium");
  const date = searchParams.get("date");
  const rawHour = searchParams.get("hour");
  const hour = rawHour !== null ? Number(rawHour) : NaN;
  const { stadium, loading } = useStadiumDetails(stadiumId, date);

  const [formOverrides, setFormOverrides] = useState({});
  const [errors, setErrors] = useState({});
  const [copiedKey, setCopiedKey] = useState(null);

  const [receipt, setReceipt] = useState(null);
  const [receiptError, setReceiptError] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const payment = stadium ? calculatePayment(stadium.slotPrice, stadium.depositPercent) : null;
  const isBookingMissing =
    !stadium || !date || !Number.isInteger(hour) || !payment;

  const form = {
    name: formOverrides.name ?? (user?.name ?? user?.fullName ?? ""),
    phone: formOverrides.phone ?? (user?.phone ?? ""),
    email: formOverrides.email ?? (user?.email ?? ""),
    note: formOverrides.note ?? "",
  };

  const handleFieldChange = (key, value) => {
    setFormOverrides((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
  };

  const handleCopy = async (key, value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      showAlert("Copied to clipboard!", "success");
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      showAlert("Failed to copy", "error");
    }
  };

  const chooseReceipt = (file) => {
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setReceiptError("Please upload a JPG or PNG file.");
      return;
    }
    if (file.size > MAX_RECEIPT_MB * 1024 * 1024) {
      setReceiptError(`The file is larger than ${MAX_RECEIPT_MB} MB.`);
      return;
    }
    setReceipt(file);
    setReceiptError("");
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    chooseReceipt(e.dataTransfer.files[0]);
  };

  const removeReceipt = () => {
    setReceipt(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleConfirm = async () => {
    const nextErrors = {};
    if (!form.name.trim()) nextErrors.name = "Please enter your name.";
    if (!/^\+?[0-9\s-]{10,15}$/.test(form.phone.trim())) {
      nextErrors.phone = "Please enter a valid phone number.";
    }
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      nextErrors.email = "Please enter a valid email address.";
    }
    setErrors(nextErrors);

    if (!receipt) setReceiptError("Please upload your transfer receipt.");
    if (Object.keys(nextErrors).length > 0 || !receipt) return;

    setSubmitting(true);
    try {
      await addBooking({ stadium, date, hour, playerDetails: form, receipt });
      setSubmitted(true);
      showAlert("Booking request submitted!", "success");
    } catch (error) {
      showAlert(error.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  return {
    user,
    loading,
    isBookingMissing,
    stadium,
    payment,
    date,
    hour,

    form,
    errors,
    handleFieldChange,

    copiedKey,
    handleCopy,

    receipt,
    receiptError,
    dragging,
    setDragging,
    fileInputRef,
    chooseReceipt,
    handleDrop,
    removeReceipt,

    submitting,
    submitted,
    handleConfirm,
    closeSuccess: () => setSubmitted(false),
    goToStadiums: () => navigate("/stadiums"),
    goToHistory: () => navigate("/bookinghistory"),
  };
}
