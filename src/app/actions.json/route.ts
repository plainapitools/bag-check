// Tells Blink clients which URLs on this site are Solana Actions.
const HEADERS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,OPTIONS", "Content-Type": "application/json" };

export const GET = () => Response.json({ rules: [{ pathPattern: "/api/actions/**", apiPath: "/api/actions/**" }] }, { headers: HEADERS });
export const OPTIONS = () => new Response(null, { headers: HEADERS });
