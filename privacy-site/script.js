(function () {
  var root = document.documentElement;
  var toggle = document.getElementById("theme-toggle");
  var storageKey = "hc_privacy_theme";

  function applyTheme(mode) {
    var next = mode === "dark" ? "dark" : "light";
    root.setAttribute("data-theme", next);
    if (toggle) {
      toggle.textContent = next === "dark" ? "Light Mode" : "Dark Mode";
    }
  }

  var initial = "light";
  try {
    var saved = window.localStorage.getItem(storageKey);
    if (saved === "dark" || saved === "light") {
      initial = saved;
    } else if (
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    ) {
      initial = "dark";
    }
  } catch (e) {
    initial = "light";
  }
  applyTheme(initial);

  if (toggle) {
    toggle.addEventListener("click", function () {
      var current =
        root.getAttribute("data-theme") === "dark" ? "dark" : "light";
      var next = current === "dark" ? "light" : "dark";
      applyTheme(next);
      try {
        window.localStorage.setItem(storageKey, next);
      } catch (e) {
        // Ignore storage errors in restricted environments.
      }
    });
  }
})();
