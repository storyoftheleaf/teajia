import { toHex } from './secretText';
import { sha256Hex } from './inquiryDomain';

export const afterSitCredentialFormat = /^[a-f0-9]{64}$/;

export function createAfterSitCredential() {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

export async function hashAfterSitCredential(credential: string) {
  return sha256Hex(credential);
}

// Recheck this in each durable operation. Possession of this credential alone
// authorizes the narrow recap projection, independent of any ownership proof.
export const currentAfterSitLink = `
  EXISTS (
    SELECT 1 FROM after_sit_live_access l
    JOIN accounts shop ON shop.id = l.account_id AND shop.status = 'active'
    WHERE l.credential_hash = ? AND l.expires_at > unixepoch()
      AND l.attendee_id = a.id AND l.event_id = a.event_id AND l.account_id = a.account_id
  )`;
