// Second delivery of a website lead: the client's own CRM, next to Telegram.
// The CRM is optional by design. Without CRM_LEAD_KEY nothing is sent, and a slow or
// failed CRM never affects the visitor or the Telegram message.

const CRM_LEAD_URL = 'https://crm.h-prime-co.com/api/leads/web';
const CRM_TIMEOUT_MS = 8000;

export interface CrmLead {
  site: 'denver-appliance' | 'denver-gym' | 'texas';
  name: string;
  phone: string;
  email?: string;
  address?: string;
  equipment?: string;
  preferred?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  gclid?: string;
  gbraid?: string;
  landing?: string;
  referrer?: string;
  page?: string;
}

/** Never throws. Empty fields are left out. Logs carry no customer data. */
export async function sendLeadToCrm(lead: CrmLead): Promise<void> {
  const key = process.env.CRM_LEAD_KEY?.trim();
  if (!key) {
    console.warn('[CRM] CRM_LEAD_KEY is not set, lead not sent to CRM');
    return;
  }

  try {
    const body = Object.fromEntries(Object.entries(lead).filter(([, value]) => Boolean(value)));
    const res = await fetch(CRM_LEAD_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-lead-key': key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(CRM_TIMEOUT_MS),
    });
    const reply = await res.json().catch(() => null);
    if (!res.ok || !reply?.ok) {
      console.error('[CRM] lead rejected:', res.status);
      return;
    }
    console.log('[CRM] lead delivered:', reply.job_no ?? 'no job number');
  } catch (error) {
    console.error('[CRM] lead not delivered:', error instanceof Error ? error.name : 'unknown error');
  }
}

/** The form sends a path; the CRM asked for a link. */
export function pageLink(page: string | undefined, referer: string | null, host: string | null): string | undefined {
  try {
    return new URL(page || referer || '', `https://${host}`).toString();
  } catch {
    return referer || undefined;
  }
}
