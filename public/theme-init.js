// Applies the saved colour theme before React loads, so a light-theme user never sees a dark flash.
// Kept in its own file (not inline) so the Content-Security-Policy can allow scripts from this site only.
try {
  if (localStorage.getItem("dealfinder.theme") === "light") document.documentElement.classList.add("light");
} catch (e) {
  /* storage blocked: keep the default dark theme */
}
