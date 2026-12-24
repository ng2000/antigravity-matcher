"use client";

import { Copy, Mail, MessageCircle, Phone } from "lucide-react";
import { formatPhone, normalisePhone, whatsappDigits } from "@/lib/phone";
import { useToast } from "../ui";
import type { ContactPerson } from "./types";

/** The unlocked contact details of a person, as buttons. */
export function ContactActions({ phone, email, person }: { phone?: string | null; email?: string | null; person?: ContactPerson | null }) {
  const toast = useToast();
  const digits = whatsappDigits(phone);
  const button = "btn-secondary";
  return (
    <div className="space-y-2 text-[15px]">
      {person && <p className="font-medium">Contact: {person.name} ({person.relation})</p>}
      {phone && <p className="font-medium">{formatPhone(phone)}</p>}
      {email && <p className="break-all font-medium">{email}</p>}
      <div className="flex flex-wrap gap-2">
        {phone && <a className={button} href={`tel:${normalisePhone(phone) ?? phone.replace(/\s/g, "")}`}><Phone className="h-4 w-4" aria-hidden="true" /> Call</a>}
        {digits && <a className={button} href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp</a>}
        {email && <a className={button} href={`mailto:${email}`}><Mail className="h-4 w-4" aria-hidden="true" /> Email</a>}
        {phone && (
          <button
            type="button"
            className={button}
            onClick={() => {
              Promise.resolve(navigator.clipboard?.writeText(formatPhone(phone)) ?? Promise.reject())
                .then(() => toast("Number copied."))
                .catch(() => toast.error("Couldn't copy the number. Press and hold it to copy."));
            }}
          >
            <Copy className="h-4 w-4" aria-hidden="true" /> Copy number
          </button>
        )}
      </div>
    </div>
  );
}
