// FenrirOS package browser: static pages, data from dkpkgs (JSON under /packages/data/). No libraries; all text goes in with textContent.
(function () {
  "use strict";
  var DATA = "/packages/data/";
  var app = document.getElementById("app");
  if (!app) return;
  var view = app.dataset.view;

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) { if (k === "text") e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function noSubmit(f) { f.onsubmit = function () { return false; }; return f; }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function getJSON(path) {
    return fetch(DATA + path).then(function (r) { if (!r.ok) throw new Error(path + ": " + r.status); return r.json(); });
  }
  function fail(e) { clear(app); app.appendChild(el("p", { "class": "error", text: "Could not load the package data (" + e.message + ")." })); }
  function human(n) {
    var u = ["B", "KiB", "MiB", "GiB"], i = 0;
    while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
    return (i ? n.toFixed(1) : String(n)) + " " + u[i];
  }
  function pkgLink(name, arch) {
    return el("a", { href: "/packages/package/?name=" + encodeURIComponent(name) + "&arch=" + encodeURIComponent(arch || "x86_64"), text: name });
  }
  function param(n) { return new URLSearchParams(location.search).get(n) || ""; }
  function setParams(o) {
    var p = new URLSearchParams();
    for (var k in o) if (o[k]) p.set(k, o[k]);
    history.replaceState(null, "", location.pathname + (p.toString() ? "?" + p : ""));
  }

  // ---- the package list ----
  function list() {
    var PAGE = 100;
    var q = el("input", { type: "search", placeholder: "Package name or description", value: param("q"), "aria-label": "Search" });
    var sub = el("select", { "aria-label": "Subpackages" }, [el("option", { value: "hide", text: "Hide subpackages" }), el("option", { value: "show", text: "Show subpackages" })]);
    sub.value = param("sub") === "show" ? "show" : "hide";
    var arch = el("select", { "aria-label": "Architecture" }, [el("option", { value: "", text: "All architectures" })]);
    var info = el("p", { "class": "meta" }), tbl = el("table"), pager = el("p", { "class": "pager" });
    var all = [], page = Math.max(1, parseInt(param("page"), 10) || 1);
    clear(app); app.appendChild(noSubmit(el("form", { "class": "filters" }, [q, arch, sub])));
    app.appendChild(info); app.appendChild(tbl); app.appendChild(pager);
    function draw() {
      var s = q.value.trim().toLowerCase();
      var rows = all.filter(function (p) {
        if (sub.value === "hide" && p.subpackage) return false;
        if (arch.value && p.arch !== arch.value) return false;
        return !s || p.name.toLowerCase().indexOf(s) >= 0 || (p.description || "").toLowerCase().indexOf(s) >= 0;
      });
      var pages = Math.max(1, Math.ceil(rows.length / PAGE));
      if (page > pages) page = pages;
      setParams({ q: q.value.trim(), sub: sub.value === "show" ? "show" : "", arch: arch.value, page: page > 1 ? String(page) : "" });
      info.textContent = rows.length + " package" + (rows.length === 1 ? "" : "s");
      clear(tbl);
      tbl.appendChild(el("thead", {}, [el("tr", {}, ["Package", "Version", "Description", "Size"].map(function (h) { return el("th", { text: h }); }))]));
      var body = el("tbody");
      rows.slice((page - 1) * PAGE, page * PAGE).forEach(function (p) {
        body.appendChild(el("tr", {}, [el("td", {}, [pkgLink(p.name, p.arch)]), el("td", { text: p.version }), el("td", { text: p.description || "" }), el("td", { text: human(p.size) })]));
      });
      tbl.appendChild(body);
      clear(pager);
      function go(n, label) { pager.appendChild(el("button", { type: "button", text: label })).onclick = function () { page = n; draw(); window.scrollTo(0, 0); }; }
      if (page > 1) go(page - 1, "« Previous");
      pager.appendChild(el("span", { text: " page " + page + " of " + pages + " " }));
      if (page < pages) go(page + 1, "Next »");
    }
    q.oninput = function () { page = 1; draw(); };
    sub.onchange = arch.onchange = function () { page = 1; draw(); };
    getJSON("packages.json").then(function (d) {
      all = d;
      var seen = {};
      d.forEach(function (p) { seen[p.arch] = 1; });
      Object.keys(seen).sort().forEach(function (a) { arch.appendChild(el("option", { value: a, text: a })); });
      arch.value = param("arch");
      draw();
    }, fail);
  }

  // ---- one package ----
  function detail() {
    var name = param("name"), archName = param("arch") || "x86_64";
    if (!name) { clear(app); app.appendChild(el("p", { text: "No package given." })); return; }
    getJSON("package/" + encodeURIComponent(archName) + "/" + encodeURIComponent(name) + ".json").then(function (p) {
      document.title = p.name + " — FenrirOS packages";
      clear(app);
      app.appendChild(el("h1", { text: p.name }));
      app.appendChild(el("p", { "class": "lead", text: p.description || "" }));
      var rows = [["Version", p.version], ["Architecture", p.arch], ["Repository", p.repo], ["License", p.license], ["Size", human(p.size)], ["Installed size", human(p.installed)], ["Files", String(p.files == null ? "" : p.files)]];
      var t = el("table", { "class": "facts" });
      rows.forEach(function (r) { if (r[1]) t.appendChild(el("tr", {}, [el("th", { text: r[0] }), el("td", { text: r[1] })])); });
      if (p.url) t.appendChild(el("tr", {}, [el("th", { text: "Project" }), el("td", {}, [el("a", { href: p.url, rel: "noopener", text: p.url })])]));
      if (p.origin && p.origin !== p.name) t.appendChild(el("tr", {}, [el("th", { text: "Split from" }), el("td", {}, [pkgLink(p.origin, p.arch)])]));
      if (p.checksum) t.appendChild(el("tr", {}, [el("th", { text: "Checksum" }), el("td", {}, [el("code", { text: p.checksum })])]));
      app.appendChild(t);
      function section(title, items, render) {
        if (!items || !items.length) return;
        var d = el("details", {}, [el("summary", { text: title + " (" + items.length + ")" })]);
        var ul = el("ul");
        items.forEach(function (i) { ul.appendChild(el("li", {}, [render(i)])); });
        d.appendChild(ul); app.appendChild(d);
      }
      section("Depends", p.depends, function (d) {
        var n = el("span", {}, [el("code", { text: d.dep })]);
        (d.providers || []).forEach(function (x, i) { n.appendChild(document.createTextNode(i ? ", " : " → ")); n.appendChild(pkgLink(x, p.arch)); });
        return n;
      });
      section("Required by", p.requiredBy, function (n) { return pkgLink(n, p.arch); });
      section("Provides", p.provides, function (s) { return el("code", { text: s }); });
      section("Subpackages", p.subpackages, function (n) { return pkgLink(n, p.arch); });
      app.appendChild(el("p", {}, [el("a", { href: "/packages/contents/?q=&package=" + encodeURIComponent(p.name), text: "Search this package's files" })]));
    }, fail);
  }

  // ---- the file search ----
  function contents() {
    var MAXSHARDS = 60, MAXROWS = 500;
    var q = el("input", { type: "search", placeholder: "File name, such as libssl.so or bash", value: param("q"), "aria-label": "File name" });
    var pk = el("input", { type: "search", placeholder: "Limit to a package (optional)", value: param("package"), "aria-label": "Package" });
    var out = el("div"), shards = null, cache = {}, run = 0;
    clear(app);
    app.appendChild(el("p", { "class": "meta", text: "Matches the start of the file name; with a / in it, any part of the path." }));
    app.appendChild(noSubmit(el("form", { "class": "filters" }, [q, pk])));
    app.appendChild(out);
    function key(s) { return s.toLowerCase().replace(/[^a-z0-9]/g, "_").slice(0, 8); }
    function shard(f) { return cache[f] || (cache[f] = getJSON("contents/" + f)); }
    function search() {
      var term = q.value.trim().toLowerCase(), want = pk.value.trim().toLowerCase(), me = ++run;
      setParams({ q: q.value.trim(), package: pk.value.trim() });
      clear(out);
      if (term.length < 2) { out.appendChild(el("p", { "class": "meta", text: "Type at least two characters." })); return; }
      var base = term.slice(term.lastIndexOf("/") + 1), k = key(base);
      if (!k) { out.appendChild(el("p", { "class": "meta", text: "Add part of a file name." })); return; }
      var hit = shards.shards.filter(function (s) { return s.key.indexOf(k) === 0 || k.indexOf(s.key) === 0; });
      if (hit.length > MAXSHARDS) { out.appendChild(el("p", { "class": "meta", text: "Too many matches for so short a name; type more." })); return; }
      out.appendChild(el("p", { "class": "meta", text: "Searching " + hit.length + " index file" + (hit.length === 1 ? "" : "s") + "…" }));
      Promise.all(hit.map(function (s) { return shard(s.file); })).then(function (lists) {
        if (me !== run) return;
        var rows = [];
        lists.forEach(function (l) {
          l.forEach(function (e) {
            var path = e[0].toLowerCase();
            if (want && e[1].toLowerCase() !== want) return;
            var ok = term.indexOf("/") >= 0 ? path.indexOf(term) >= 0 : path.slice(path.lastIndexOf("/") + 1).indexOf(term) === 0;
            if (ok) rows.push(e);
          });
        });
        clear(out);
        out.appendChild(el("p", { "class": "meta", text: rows.length + " file" + (rows.length === 1 ? "" : "s") + (rows.length > MAXROWS ? " (first " + MAXROWS + " shown)" : "") }));
        var t = el("table", {}, [el("thead", {}, [el("tr", {}, ["File", "Package"].map(function (h) { return el("th", { text: h }); }))])]);
        var b = el("tbody");
        rows.slice(0, MAXROWS).forEach(function (e) {
          b.appendChild(el("tr", {}, [el("td", {}, [el("code", { text: e[0] })]), el("td", {}, [pkgLink(e[1], e[2])])]));
        });
        t.appendChild(b); out.appendChild(t);
      }, fail);
    }
    q.oninput = pk.oninput = search;
    getJSON("contents/shards.json").then(function (d) { shards = d; search(); }, fail);
  }

  ({ list: list, detail: detail, contents: contents })[view](); 
})();
