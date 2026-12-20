import sanitizeHtml from "sanitize-html";

// Script, form, style block, dan iframe dibuang. Gambar remote dipertahankan di sini dan baru
// dialihkan lewat proxy saat email dibuka (lihat proxyImages), sehingga tidak pernah dimuat langsung.
export function sanitizeEmailHtml(dirty: string) {
  return sanitizeHtml(dirty, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "img", "center", "font"],
    allowedAttributes: {
      "*": ["align", "valign", "width", "height", "bgcolor", "colspan", "rowspan"],
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "width", "height"],
      font: ["color", "face", "size"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["data", "http", "https"] },
    allowProtocolRelative: false,
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer nofollow" }),
    },
  });
}
