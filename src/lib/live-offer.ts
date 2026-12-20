import { mintOfferLink } from "./billing";

export async function makeOfferLink(invoiceId: string) {
  const result = await mintOfferLink({
    data: { invoiceId, origin: window.location.origin },
  });
  if (!result.ok) throw new Error(result.error || "Couldn’t make an accept link.");
  return result.url;
}
