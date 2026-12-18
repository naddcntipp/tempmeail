import sanitizeHtml from "sanitize-html";

// Gambar remote, script, form, style block, dan iframe dibuang.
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
    allowedSchemesByTag: { img: ["data"] },
    allowProtocolRelative: false,
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer nofollow" }),
    },
  });
}
