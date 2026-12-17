import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "ayemachine",
    compatibilityDate: "2026-12-10",
    domains: ["ayemachine.wecodefire.com"],
    workersDev: false,
    previewUrls: false,
  },
});
