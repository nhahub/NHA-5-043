import { useState } from "react";
import Button from "../../../Components/Button.jsx";
import InputField from "../../../Components/Fields/InputFields.jsx";
import { useAuth } from "../../../Context/Auth/AuthContext.js";
import { sendContactMessage } from "../../../services/contactService.js";

const fieldBorder =
  "px-[16px] rounded-[12px] border border-[#CBD5E1] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] transition-colors";
const EGYPT_MOBILE = /^(\+?20|0)?1[0125]\d{8}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_MESSAGE = 2000;

function validate(form) {
  const errors = {};
  const name = form.name.trim();
  if (name.length < 2 || name.length > 60) errors.name = "Enter your name (2-60 characters).";
  if (!EGYPT_MOBILE.test(form.phone.replace(/[\s-]/g, ""))) errors.phone = "Enter an Egyptian mobile number, e.g. 01012345678.";
  if (form.email.trim() && !EMAIL.test(form.email.trim())) errors.email = "Enter a valid email or leave it empty.";
  const message = form.message.trim();
  if (message.length < 10) errors.message = "Tell us a bit more (at least 10 characters).";
  else if (message.length > MAX_MESSAGE) errors.message = `Keep it under ${MAX_MESSAGE} characters.`;
  return errors;
}

function Field({ id, label, error, children }) {
  return (
    <div className="flex flex-col gap-[8px]">
      <label htmlFor={id} className="text-[15px] sm:text-[16px] font-medium text-[#17243B]">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-[13px] text-[#C0353F]">
          {error}
        </p>
      )}
    </div>
  );
}

export default function ContactForm() {
  const { user } = useAuth();
  const blank = () => ({ name: user?.name ?? "", phone: user?.phone ?? "", email: user?.email ?? "", message: "" });

  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState("");
  const [sent, setSent] = useState(false);

  const handleChange = (e) => {
    const { id, value } = e.target;
    setForm((f) => ({ ...f, [id]: value }));
    if (errors[id]) setErrors((prev) => ({ ...prev, [id]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    setServerError("");
    try {
      await sendContactMessage(form);
      setSent(true);
      setForm(blank());
    } catch (error) {
      setServerError(error.message || "Couldn't send your message. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const inputProps = (id) => ({
    id,
    value: form[id],
    onChange: handleChange,
    disabled: busy,
    "aria-invalid": Boolean(errors[id]),
    "aria-describedby": errors[id] ? `${id}-error` : undefined,
  });

  if (sent) {
    return (
      <div className="w-full p-[20px] sm:p-[28px] lg:p-[36px] rounded-[20px] lg:rounded-[24px] bg-white border border-[#E2E8F0] shadow-[0_8px_28px_rgba(23,36,59,0.07)] flex flex-col items-start gap-[14px]">
        <h2 className="text-[22px] sm:text-[26px] font-bold text-[#17243B]">Message sent ✓</h2>
        <p role="status" className="text-[15px] leading-[1.55] text-[#52627A]">
          Thanks for reaching out. Our team will get back to you within 24 hours
          {user ? " by phone or email." : " on the phone number you gave us."}
        </p>
        <Button
          type="button"
          title="Send another message"
          onClick={() => setSent(false)}
          others="h-[46px] justify-center rounded-[12px] border border-[#2563EB] px-[20px] text-[15px] font-bold text-[#2563EB] hover:bg-[#EFF6FF] transition-colors"
        />
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="w-full p-[20px] sm:p-[28px] lg:p-[36px] rounded-[20px] lg:rounded-[24px] bg-white border border-[#E2E8F0] shadow-[0_8px_28px_rgba(23,36,59,0.07)] flex flex-col gap-[18px] lg:gap-[22px]"
    >
      <h2 className="text-[22px] sm:text-[26px] lg:text-[28px] font-bold tracking-[-0.01em] text-[#17243B]">
        Send us a message
      </h2>

      <Field id="name" label="Name" error={errors.name}>
        <InputField {...inputProps("name")} autoComplete="name" className={`${fieldBorder} h-[52px]`} />
      </Field>

      <Field id="phone" label="Phone" error={errors.phone}>
        <InputField
          {...inputProps("phone")}
          type="tel"
          autoComplete="tel"
          placeholder="01012345678"
          className={`${fieldBorder} h-[52px]`}
        />
      </Field>

      <Field id="email" label="Email (optional)" error={errors.email}>
        <InputField
          {...inputProps("email")}
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          className={`${fieldBorder} h-[52px]`}
        />
      </Field>

      <Field id="message" label="Message" error={errors.message}>
        <InputField
          {...inputProps("message")}
          rows={5}
          maxLength={MAX_MESSAGE}
          placeholder="How can we help? Include your booking number if it's about a booking."
          className={`${fieldBorder} py-[14px]`}
        />
      </Field>

      {serverError && (
        <p role="alert" className="text-[14px] text-[#C0353F]">
          {serverError}
        </p>
      )}

      <Button
        title={busy ? "Sending..." : "Send message"}
        type="submit"
        disabled={busy}
        others="w-full h-[46px] justify-center rounded-[12px] bg-[#2563EB] text-white text-[15px] sm:text-[16px] font-bold hover:bg-[#1D4ED8] transition-colors disabled:opacity-60 disabled:cursor-wait"
      />
    </form>
  );
}
