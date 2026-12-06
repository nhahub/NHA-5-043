import { useId } from "react";
import InputField from "../../../Components/Fields/InputFields.jsx";
import { OTP_LENGTH } from "./otpConstants.js";

export default function OtpInput({ value, onChange, error = false }) {
  const base = useId();
  const focusCell = (i) => document.getElementById(`${base}-${i}`)?.focus();

  function setDigit(i, digit) {
    const next = [...value];
    next[i] = digit;
    onChange(next);
  }

  function handleChange(i, e) {
    const digits = e.target.value.replace(/\D/g, "");
    if (!digits) return setDigit(i, "");
    setDigit(i, digits.slice(-1));
    if (i < OTP_LENGTH - 1) focusCell(i + 1);
  }

  function handleKeyDown(i, e) {
    if (e.key === "Backspace") {
      e.preventDefault();
      if (value[i]) setDigit(i, "");
      else if (i > 0) {
        setDigit(i - 1, "");
        focusCell(i - 1);
      }
    } else if (e.key === "ArrowLeft" && i > 0) {
      e.preventDefault();
      focusCell(i - 1);
    } else if (e.key === "ArrowRight" && i < OTP_LENGTH - 1) {
      e.preventDefault();
      focusCell(i + 1);
    }
  }

  function handlePaste(e) {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    onChange(Array.from({ length: OTP_LENGTH }, (_, i) => pasted[i] ?? ""));
    focusCell(Math.min(pasted.length, OTP_LENGTH - 1));
  }

  return (
    <div className="flex justify-between gap-[8px] sm:gap-[12px]">
      {value.map((digit, i) => (
        <div
          key={i}
          className={`flex h-[64px] w-full items-center rounded-[14px] border bg-white px-[4px] transition-colors ${
            error ? "border-[#C0353F]" : "border-[#E2E8F0] focus-within:border-[#2563EB]"
          }`}
        >
          <InputField
            id={`${base}-${i}`}
            value={digit}
            onChange={(e) => handleChange(i, e)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={handlePaste}
            onFocus={(e) => e.target.select()}
            inputMode="numeric"
            maxLength={1}
            autoComplete={i === 0 ? "one-time-code" : "off"}
            aria-label={`Digit ${i + 1}`}
            className="text-center text-[22px] font-semibold"
          />
        </div>
      ))}
    </div>
  );
}
