/*
 * For a forwarding page, which stands at a vehicle page's old address (docs/SCHEMA.md §9): opens its
 * one link, the page that replaced it, and keeps the card named in the address. Back skips it.
 */
window.location.replace(document.querySelector("a").href + window.location.hash);
