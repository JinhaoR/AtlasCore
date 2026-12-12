// esbuild injects this binding only in preview bundles. The real site's
// presentation code can read and write fixtures without touching disk.
const records = new Map();
export const localStorage = {
  getItem: key => records.get(key) ?? null,
  setItem: (key, value) => records.set(key, value),
};
