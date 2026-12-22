import "../netlify/functions/reminder-background.mjs";
import { readFileSync } from "node:fs";
import { apiVersion } from "../netlify/functions/api.mjs";
import "../netlify/functions/agenda.mjs";
const pkg = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url)),
);
if (apiVersion !== pkg.version || apiVersion !== "3.2.2")
  throw Error("Copie a pasta netlify completa da versão 3.2.");
