import { defineConfig, loadEnv } from "vite";
export default defineConfig(({ mode }) => {
  const vars = loadEnv(mode, process.cwd(), "VITE_");
  const k = vars.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (k && !k.startsWith("sb_publishable_")) {
    let role;
    try {
      role = JSON.parse(Buffer.from(k.split(".")[1], "base64url")).role;
    } catch {}
    if (role !== "anon")
      throw Error(
        "Use apenas a chave publicável ou anon em VITE_SUPABASE_PUBLISHABLE_KEY.",
      );
  }
  return {
    build: {
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("/node_modules/@supabase/")) return "supabase";
            if (id.includes("/node_modules/leaflet/")) return "leaflet";
          },
        },
      },
    },
  };
});
