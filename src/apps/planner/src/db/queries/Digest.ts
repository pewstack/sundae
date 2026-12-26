export function hex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function digest(value: string) {
  return hex(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))),
  );
}

/**
 * Identifies the current link without exposing the token or its stored digest.
 * @param source - The newly issued token or the digest read from storage.
 * @returns A stable identifier that changes when the link is replaced.
 */
export async function calendarGeneration(source: { token: string } | { digest: string }) {
  const stored = 'token' in source ? await digest(source.token) : source.digest;
  return await digest(`planner:calendar:generation:${stored}`);
}
