import { fetchWithTimeout, getApiOrigin } from './api';

/** A note to Teajia about its services. `email` is the way to answer: an address, or a WhatsApp number. */
export interface ConsultInquiry {
  name: string;
  email: string;
  whatsapp?: string;
  location?: string;
  vision: string;
  interests?: string[];
  referral?: string;
}

/** Saves the note with the shop's other inquiries in Manage. Throws unless it arrived. */
export async function sendConsultInquiry(inquiry: ConsultInquiry): Promise<void> {
  const apiUrl = getApiOrigin();
  if (!apiUrl) throw new Error('API origin is not configured');
  const res = await fetchWithTimeout(`${apiUrl}/api/inquiries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source: 'consult', ...inquiry }),
  });
  if (!res.ok) throw new Error(`API responded ${res.status}`);
}
