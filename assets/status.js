// FenrirOS build status: reads status.json, which dkbuild writes on the build server when a build starts or ends
// (dkbuild's src/status.zig; served at repo.fenriros.dev/status/). No libraries; all text goes in with textContent.
(function () {
  "use strict";
  var box = document.getElementById("status");
  if (!box) return;
  var SRC = box.dataset.src;
  var REFRESH = 60; // seconds
  // a status older than this while builds run means the server stopped writing it
  var STALE = 3 * 3600;

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) { if (k === "text") e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : (many || one + "s")); }
  function ago(t, now) {
    var s = Math.max(0, now - t);
    if (s < 90) return "just now";
    if (s < 5400) return Math.round(s / 60) + " min ago";
    if (s < 2 * 86400) return Math.round(s / 3600) + " h ago";
    return Math.round(s / 86400) + " days ago";
  }
  function span(s) {
    if (s < 60) return s + " s";
    if (s < 3600) return Math.floor(s / 60) + " min";
    return Math.floor(s / 3600) + " h " + Math.floor((s % 3600) / 60) + " min";
  }
  function when(t, now) {
    return el("time", { datetime: new Date(t * 1000).toISOString(), title: new Date(t * 1000).toLocaleString(), text: ago(t, now) });
  }
  // a build id is name-version-rRELEASE: the name links to the package page
  function pkgLink(id) {
    var m = /^(.+)-([^-]+)-r(\d+)$/.exec(id);
    if (!m) return document.createTextNode(id);
    return el("span", {}, [el("a", { href: "/packages/package/?name=" + encodeURIComponent(m[1]) + "&arch=x86_64", text: m[1] }), " " + m[2] + "-r" + m[3]]);
  }
  function section(title, kids) { return [el("h2", { text: title })].concat(kids); }
  function names(list, total, what) {
    if (!list.length) return [el("p", { "class": "meta", text: "None." })];
    var ul = el("ul", {}, list.map(function (n) { return el("li", {}, [/^[a-z0-9]/i.test(n) && /-r\d+$/.test(n) ? pkgLink(n) : document.createTextNode(n)]); }));
    var d = el("details", {}, [el("summary", { text: "Show " + (total > list.length ? "the first " + list.length + " of " + total : plural(list.length, what)) }), ul]);
    return [d];
  }

  function draw(s) {
    var now = Math.floor(Date.now() / 1000);
    var out = [];
    var running = s.running || [], queued = s.queued || [], recent = s.recent || [];
    var stale = now - s.updated > STALE;

    // the advice first: is this a good time to update?
    var advice = el("div", { "class": "card" });
    var repo = s.repo;
    if (!repo) {
      advice.appendChild(el("p", { text: "The repository has not been checked yet." }));
    } else {
      // new_broken: what broke since the last run ended (older status files have only broken)
      var fresh = repo.new_broken !== undefined ? repo.new_broken : repo.broken;
      var gaps = repo.broken - fresh;
      if (fresh > 0) {
        advice.appendChild(el("h3", { text: "Wait before updating" }));
        advice.appendChild(el("p", { text: plural(fresh, "package") + " of " + repo.packages + " in the repository need something no package in it provides yet, usually a library that moved to a new version while the programs that use it are still being rebuilt. An upgrade now can leave those programs unable to start." }));
      } else {
        advice.appendChild(el("h3", { text: "Safe to update" }));
        advice.appendChild(el("p", { text: "Nothing in the repository has lost a dependency since the last build run ended. " + (running.length || s.planned_total ? "Builds are still running, so more updates will follow." : "Nothing is building.") }));
      }
      if (gaps > 0) advice.appendChild(el("p", { "class": "meta", text: plural(gaps, "package") + " have long-standing gaps: a dependency that has not been packaged yet (they are listed below). They cannot be installed, but an update does not touch them." }));
    }
    if (repo) advice.appendChild(el("p", { "class": "meta" }, ["Checked ", when(repo.checked, now), "."]));
    out.push(advice);

    var head = el("p", { "class": "meta" }, ["Updated ", when(s.updated, now), " (the page reloads it every minute). Build run started ", when(s.run_started, now), "."]);
    out.push(head);
    if (stale && running.length) out.push(el("p", { "class": "error", text: "The build server has not reported for " + span(now - s.updated) + ": it may be down or stopped." }));

    out = out.concat(section("Building now", [running.length ? el("table", {}, [
      el("thead", {}, [el("tr", {}, [el("th", { text: "Package" }), el("th", { text: "For" })])]),
      el("tbody", {}, running.map(function (r) { return el("tr", {}, [el("td", {}, [pkgLink(r.id)]), el("td", { text: span(Math.max(0, now - r.since)) })]); }))
    ]) : el("p", { "class": "meta", text: "Nothing." })]));

    var plannedText = plural(s.planned_total || 0, "build") + " planned in this run";
    if (s.undecided) plannedText += "; " + s.undecided + " more are rebuilt only if what they are built against comes out different";
    out = out.concat(section("Planned", [el("p", { text: plannedText + "." })].concat(names(s.planned || [], s.planned_total || 0, "build"))));
    if (queued.length) out = out.concat(section("Queued by hand", [el("p", { text: queued.join(", ") })]));

    if (repo && repo.missing && repo.missing.length) {
      out = out.concat(section("Missing dependencies", [
        el("p", { text: "What packages in the repository need and no package provides, with the packages that need it. New: missing since the last build run ended, or a library that moved to a new version; the others are long-standing gaps." }),
        el("table", {}, [
          el("thead", {}, [el("tr", {}, [el("th", { text: "Needs" }), el("th", { text: "Since" }), el("th", { text: "Packages" }), el("th", { text: "Among them" })])]),
          el("tbody", {}, repo.missing.map(function (m) {
            var since = el("td", { text: m.new === false ? "long-standing" : "new" });
            if (m.new !== false) since.setAttribute("class", "error");
            return el("tr", {}, [el("td", {}, [el("code", { text: m.dependency })]), since, el("td", { text: String(m.dependents) }), el("td", { text: m.examples.join(", ") + (m.dependents > m.examples.length ? ", ..." : "") })]);
          }))
        ])
      ]));
    }

    var failed = recent.filter(function (r) { return r.result === "failed"; }).length;
    out = out.concat(section("Recent results", [
      el("p", { "class": "meta", text: "The last " + plural(recent.length, "result") + ", newest first" + (failed ? "; " + failed + " failed" : "") + ". A failed build shows the end of its log." }),
      recent.length ? el("table", {}, [
        el("thead", {}, [el("tr", {}, [el("th", { text: "When" }), el("th", { text: "Package" }), el("th", { text: "Result" })])]),
        el("tbody", {}, recent.map(function (r) {
          var res = el("td", { text: r.result });
          if (r.result === "failed") res.setAttribute("class", "error");
          if (r.result === "skipped" && r.reason) res.textContent = "skipped (needs " + r.reason + ")";
          var pkg = el("td", {}, [pkgLink(r.id)]);
          if (r.log_tail) pkg.appendChild(el("details", {}, [el("summary", { text: "end of the log" }), el("pre", {}, [el("code", { text: r.log_tail })])]));
          return el("tr", {}, [el("td", {}, [when(r.time, now)]), pkg, res]);
        }))
      ]) : el("p", { "class": "meta", text: "None yet." })
    ]));

    // keep the open log tails open across a refresh
    var open = {};
    box.querySelectorAll("details[open] > summary").forEach(function (sm) { open[sm.parentNode.parentNode.textContent.slice(0, 80)] = true; });
    clear(box);
    out.forEach(function (n) { box.appendChild(n); });
    box.querySelectorAll("details > summary").forEach(function (sm) { if (open[sm.parentNode.parentNode.textContent.slice(0, 80)]) sm.parentNode.open = true; });
  }

  function load() {
    fetch(SRC, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    }).then(draw).catch(function (e) {
      if (box.querySelector("h2")) return; // keep the last good view
      clear(box);
      box.appendChild(el("p", { "class": "error", text: "Could not load the build status (" + e.message + ")." }));
    });
  }
  load();
  setInterval(load, REFRESH * 1000);
})();
