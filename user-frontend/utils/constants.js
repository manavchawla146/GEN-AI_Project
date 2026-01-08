// Declared ONCE for entire app
window.STATIC_BASE = "http://127.0.0.1:5000";

window.resolveImage = function(src) {
  if (!src) return "";
  if (/^https?:\/\//i.test(src)) return src;
  return `${window.STATIC_BASE}${src.startsWith("/") ? "" : "/"}${src}`;
};
