(() => {
  const api = String(window.FONT_LIBRARY_API || "").trim();
  const select = document.getElementById("typeFont");
  const search = document.getElementById("typeFontSearch");
  const preview = document.getElementById("typePreview");
  const status = document.getElementById("typeStatus");
  if (!api || !window.FontLibrary || !select || !search || !preview) return;

  let timer = 0;
  let records = new Map();
  let remoteGroup = select.querySelector('optgroup[data-font-library="remote"]');
  if (!remoteGroup) {
    remoteGroup = document.createElement("optgroup");
    remoteGroup.label = "کتابخانه فونت‌های شخصی";
    remoteGroup.dataset.fontLibrary = "remote";
    select.appendChild(remoteGroup);
  }

  function addFonts(fonts, query) {
    fonts.forEach((font) => {
      records.set(font.id, font);
      let option = [...select.options].find((item) => item.value.toLocaleLowerCase() === font.family.toLocaleLowerCase());
      if (!option) {
        option = [...remoteGroup.options].find((item) => item.dataset.fontId === font.id);
      }
      if (!option) {
        option = document.createElement("option");
        option.value = font.family;
        option.textContent = font.family;
        remoteGroup.appendChild(option);
      }
      option.dataset.fontId = font.id;
      option.dataset.fontSource = "remote";
      option.hidden = Boolean(query) && !font.family.toLocaleLowerCase().includes(query.toLocaleLowerCase());
      option.title = "استفاده‌شده: " + Number(font.use_count || 0) + " بار";
    });
    remoteGroup.hidden = [...remoteGroup.options].every((option) => option.hidden);
  }

  async function searchRemote(query) {
    try {
      const fonts = await window.FontLibrary.search(query);
      addFonts(fonts, query);
    } catch (error) {
      if (status) status.textContent = "اتصال به کتابخانه آنلاین فونت برقرار نشد.";
    }
  }

  async function loadSelected() {
    const option = select.selectedOptions[0];
    const id = option && option.dataset.fontId;
    if (!id) return;
    const font = records.get(id);
    if (!font) return;
    try {
      await window.FontLibrary.load(font);
      preview.style.fontFamily = '"' + font.family.replace(/["\\]/g, "") + '",Tahoma,sans-serif';
      if (status) status.textContent = "فونت «" + font.family + "» از کتابخانه آنلاین بارگذاری شد.";
    } catch (error) {
      if (status) status.textContent = "بارگذاری این فونت انجام نشد؛ دوباره تلاش کن.";
    }
  }

  search.addEventListener("input", () => {
    window.clearTimeout(timer);
    const query = search.value.trim();
    timer = window.setTimeout(() => searchRemote(query), 250);
  });
  select.addEventListener("change", loadSelected);
  searchRemote("");
})();