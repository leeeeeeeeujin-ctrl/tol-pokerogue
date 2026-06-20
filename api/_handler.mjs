import { handleRequest } from "../server/src/server.mjs";

export default async function handler(req, res) {
  req.url = req.url?.replace(/^\/api(?=\/|$)/, "") || "/";
  await handleRequest(req, res);
}
