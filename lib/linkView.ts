// An email scanner or link preview opening a link is not the client reading it. This catches the common
// ones by their user agent. It is a best guess, and the screen says "opened", never "read".
const BOTS = /bot|crawl|spider|preview|scan|barracuda|proofpoint|mimecast|safelinks|outlook|headless|curl|wget|python|node-fetch|go-http|java\//i;

export function looksLikeBot(userAgent: string | null | undefined): boolean {
  const ua = (userAgent ?? "").trim();
  return ua === "" || BOTS.test(ua);
}
