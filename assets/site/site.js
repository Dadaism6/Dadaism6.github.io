/* chendaduan.com: small behaviours shared by every page. No dependencies. */
(function () {
  "use strict";
  var root = document.documentElement;

  // Navigation: hairline once the page has scrolled, and the menu button on small screens.
  var nav = document.getElementById("nav");
  function onScroll() { if (nav) nav.classList.toggle("is-stuck", window.scrollY > 4); }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  var menu = document.querySelector(".nav__menu");
  var links = document.getElementById("nav-links");
  if (menu && links) {
    menu.addEventListener("click", function () {
      var open = links.classList.toggle("is-open");
      menu.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  // Light and dark. The choice is remembered; without one the system setting decides (see head.html).
  var toggle = document.querySelector("[data-theme-toggle]");
  if (toggle) {
    toggle.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("theme", next); } catch (e) {}
      document.dispatchEvent(new CustomEvent("themechange"));
    });
  }

  // Links to other sites open in a new tab.
  var anchors = document.querySelectorAll("a[href^='http']");
  for (var i = 0; i < anchors.length; i++) {
    if (anchors[i].hostname && anchors[i].hostname !== window.location.hostname) {
      anchors[i].target = "_blank";
      anchors[i].rel = "noopener";
    }
  }

  // Publications: filter by topic.
  var filters = document.getElementById("pub-filters");
  if (filters) {
    var chips = filters.querySelectorAll("[data-filter]");
    var pubs = document.querySelectorAll(".pub");
    var years = document.querySelectorAll(".pub-year");
    var apply = function (key) {
      var j;
      for (j = 0; j < chips.length; j++) {
        chips[j].setAttribute("aria-pressed", chips[j].getAttribute("data-filter") === key ? "true" : "false");
      }
      for (j = 0; j < pubs.length; j++) {
        pubs[j].hidden = !(key === "all" || pubs[j].getAttribute("data-topic") === key);
      }
      for (j = 0; j < years.length; j++) {
        years[j].hidden = years[j].querySelectorAll(".pub:not([hidden])").length === 0;
      }
    };
    for (var c = 0; c < chips.length; c++) {
      chips[c].addEventListener("click", function () { apply(this.getAttribute("data-filter")); });
    }
    var wanted = window.location.hash.replace("#", "");
    if (wanted && filters.querySelector("[data-filter='" + wanted + "']")) apply(wanted);
  }

  // Teaser videos play only while they are on screen.
  var videos = document.querySelectorAll("video[data-autoplay]");
  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (videos.length && still) {
    for (var v = 0; v < videos.length; v++) videos[v].controls = true;
  } else if (videos.length && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { var pr = entry.target.play(); if (pr && pr.catch) pr.catch(function () {}); }
        else entry.target.pause();
      });
    }, { threshold: 0.35 });
    for (var k = 0; k < videos.length; k++) io.observe(videos[k]);
  }
})();
