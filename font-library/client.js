/* Font Library client adapter.
   Set window.FONT_LIBRARY_API to the deployed Worker URL before loading this file. */
(() => {
  const api = String(window.FONT_LIBRARY_API || "").replace(/\/+$/, "");
  if (!api) return;
  const cache = new Map();
  window.FontLibrary = {
    async search(query = "") {
      const response = await fetch(api + "/api/fonts?q=" + encodeURIComponent(query));
      if (!response.ok) throw new Error("Font catalogue unavailable");
      const data = await response.json();
      return Array.isArray(data.fonts) ? data.fonts : [];
    },
    async load(font) {
      if (!font || !font.id) throw new Error("Invalid font record");
      const used = await fetch(api + "/api/font/" + encodeURIComponent(font.id) + "/use", { method: "POST" });
      if (!used.ok) throw new Error("Could not record font usage");
      if (cache.has(font.id)) return cache.get(font.id);
      const response = await fetch(api + "/api/font/" + encodeURIComponent(font.id));
      if (!response.ok) throw new Error("Font file unavailable");
      const objectUrl = URL.createObjectURL(await response.blob());
      const face = new FontFace(font.family, "url(" + objectUrl + ")");
      await face.load();
      document.fonts.add(face);
      const loaded = { family: font.family, objectUrl, face };
      cache.set(font.id, loaded);
      return loaded;
    },
    async usage() {
      const response = await fetch(api + "/api/usage");
      if (!response.ok) throw new Error("Usage data unavailable");
      return response.json();
    }
  };
})();