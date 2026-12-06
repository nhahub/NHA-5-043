import { api } from "../api/client.js";

export async function sendContactMessage({ name, phone, email, message }) {
  const body = {
    name: name.trim(),
    phone: phone.replace(/[\s-]/g, ""),
    message: message.trim(),
  };
  if (email.trim()) body.email = email.trim();
  return api.post("/contact", body);
}
