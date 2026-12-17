/* Field Reports: list (/field/) and one report (/field/<id>).
   Data comes from the QSL Tracker app through nginx:
     /field/api/index.json, /field/api/report/<id>.json, /field/photos/... */
(function () {
  "use strict";

  var BAND_COLORS = {
    "160M": "#c084fc", "80M": "#a78bfa", "60M": "#818cf8", "40M": "#60a5fa", "30M": "#38bdf8",
    "20M": "#2dd4bf", "17M": "#4ade80", "15M": "#a3e635", "12M": "#facc15", "10M": "#fb923c",
    "6M": "#f87171", "2M": "#f472b6", "1.25M": "#e879f9", "70CM": "#fda4af"
  };
  function bandColor(b) { return BAND_COLORS[(b || "").toUpperCase()] || "#93a1b0"; }
  function bandLabel(b) { return (b || "?").toLowerCase(); }

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "style") n.setAttribute("style", attrs[k]);
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function num(n) { return (n || 0).toLocaleString("en-US"); }
  function plural(n, one, many) { return num(n) + " " + (n === 1 ? one : (many || one + "s")); }

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function parseIso(s) { return s ? new Date(s) : null; }
  function fmtDate(iso) {
    var d = parseIso(iso); if (!d || isNaN(d)) return "";
    return MONTHS[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + d.getUTCFullYear();
  }
  function fmtUtc(iso) {
    var d = parseIso(iso); if (!d || isNaN(d)) return "";
    return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0") + "z";
  }
  function fmtDuration(min) {
    if (!min) return "—";
    var h = Math.floor(min / 60), m = min % 60;
    return h ? h + "h " + String(m).padStart(2, "0") + "m" : m + "m";
  }
  function parkLine(parks) {
    return parks.map(function (p) { return p.ref; }).join(" + ");
  }

  function getJSON(url) {
    return fetch(url, { headers: { "Accept": "application/json" } }).then(function (r) {
      if (r.status === 404) { var e = new Error("not found"); e.status = 404; throw e; }
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  function bandChips(bands) {
    return el("ul", { "class": "fr-chips", "aria-label": "Bands" }, bands.map(function (b) {
      return el("li", { "class": "fr-chip", style: "--c:" + bandColor(b), text: bandLabel(b) });
    }));
  }

  function modeChips(modes) {
    if (!modes || !modes.length) return null;
    return el("ul", { "class": "fr-chips fr-modes", "aria-label": "Modes" }, modes.map(function (m) {
      return el("li", { "class": "fr-chip fr-mode", text: m });
    }));
  }

  function validBadge(valid, days) {
    if (valid) return el("span", { "class": "fr-badge ok", title: "10 or more QSOs in a UTC day" }, ["✓ Valid activation"]);
    return el("span", { "class": "fr-badge short", title: "POTA needs 10 QSOs in one UTC day" }, ["Under 10 QSOs"]);
  }

  /* ------------------------------------------------------------------ list */

  function renderList(root) {
    getJSON("/field/api/index.json").then(function (data) {
      root.innerHTML = "";
      var t = data.totals || {};
      if (!data.reports || !data.reports.length) {
        root.appendChild(el("p", { "class": "fr-empty", text: "No field reports yet. Check back after the next activation." }));
        return;
      }
      root.appendChild(el("div", { "class": "fr-totals", role: "list" }, [
        ["Activations", t.activations], ["Parks", t.parks], ["QSOs", t.qsos], ["States", t.states],
        ["DXCC", t.entities], ["Photos", t.photos]
      ].map(function (p) { return el("div", { role: "listitem" }, [el("b", { text: num(p[1]) }), el("span", { text: p[0] })]); })));

      var grid = el("ul", { "class": "fr-grid" });
      data.reports.forEach(function (r) {
        var ref = parkLine(r.parks);
        var park = r.parks[0] || {};
        var cover = r.cover
          ? el("img", { src: r.cover, alt: "", loading: "lazy" })
          : el("div", { "class": "fr-cover-blank", "aria-hidden": "true", text: ref || "KN0BLE" });
        var gear = [r.radio, r.antenna].filter(Boolean).join(" · ");
        grid.appendChild(el("li", null, [
          el("a", { "class": "fr-card", href: "/field/" + encodeURIComponent(r.id) }, [
            el("div", { "class": "fr-cover" }, [cover, r.cover && ref ? el("span", { "class": "fr-ref", text: ref }) : null]),
            el("div", { "class": "fr-card-body" }, [
              el("h2", { text: r.title }),
              el("p", { "class": "fr-meta", text: [fmtDate(r.first), park.location].filter(Boolean).join(" · ") }),
              gear ? el("p", { "class": "fr-meta", text: gear }) : null,
              el("div", { "class": "fr-chip-rows" }, [bandChips(r.bands || []), modeChips(r.modes)]),
              el("div", { "class": "fr-card-stats" }, [
                el("span", null, [el("b", { text: num(r.qsos) }), " QSOs"]),
                r.states ? el("span", null, [el("b", { text: num(r.states) }), r.states === 1 ? " state" : " states"]) : null,
                r.p2p ? el("span", null, [el("b", { text: num(r.p2p) }), " P2P"]) : null,
                validBadge(r.valid)
              ])
            ])
          ])
        ]));
      });
      root.appendChild(grid);
    }).catch(function () {
      root.innerHTML = "";
      root.appendChild(el("p", { "class": "fr-empty", text: "Couldn't load the field reports right now. Try again in a minute." }));
    });
  }

  /* ---------------------------------------------------------------- report */

  function tile(value, label, extra, cls) {
    return el("div", { "class": "fr-tile" + (cls ? " " + cls : "") }, [
      el("b", { text: value }), el("span", { text: label }), extra ? el("small", { text: extra }) : null
    ]);
  }

  function bars(title, items, key, colorFn) {
    var max = Math.max.apply(null, items.map(function (i) { return i.n; }).concat([1]));
    return el("div", { "class": "fr-chart" }, [
      el("h3", { text: title }),
      el("ul", { "class": "fr-bars" }, items.map(function (i) {
        return el("li", null, [
          el("span", { "class": "lab", text: key === "band" ? bandLabel(i.band) : i[key] }),
          el("span", { "class": "track", "aria-hidden": "true" }, [
            el("span", { "class": "fill", style: "display:block;width:" + (100 * i.n / max).toFixed(1) + "%;--c:" + colorFn(i) })
          ]),
          el("span", { "class": "num", text: num(i.n) })
        ]);
      }))
    ]);
  }

  function timeline(stats) {
    var bins = stats.timeline || [];
    if (bins.length < 2) return null;
    var max = Math.max.apply(null, bins.map(function (b) { return b.n; }).concat([1]));
    var wrap = el("div", { "class": "fr-chart" }, [el("h3", { text: "QSOs per " + stats.bin_minutes + " min (UTC)" })]);
    wrap.appendChild(el("div", { "class": "fr-timeline", role: "img",
      "aria-label": "Activity over time, peak " + max + " QSOs in " + stats.bin_minutes + " minutes" },
      bins.map(function (b) {
        return el("i", { "class": b.n ? "" : "zero", style: "height:" + (100 * b.n / max).toFixed(1) + "%",
                         title: fmtUtc(b.t) + " — " + b.n + " QSO" + (b.n === 1 ? "" : "s") });
      })));
    wrap.appendChild(el("div", { "class": "fr-axis" }, [el("span", { text: fmtUtc(stats.first) }), el("span", { text: fmtUtc(stats.last) })]));
    var days = el("div", { "class": "fr-days" });
    (stats.utc_days || []).forEach(function (d) {
      days.appendChild(el("span", { "class": "fr-badge " + (d.valid ? "ok" : "short") },
        [d.date.slice(5).replace("-", "/") + " UTC: " + d.qsos + (d.valid ? " ✓" : "")]));
    });
    wrap.appendChild(days);
    return wrap;
  }

  function infographic(r) {
    var s = r.stats;
    var far = s.farthest;
    var tiles = el("div", { "class": "fr-tiles" }, [
      tile(num(s.qsos), "QSOs", plural(s.unique_calls, "unique call"), "hero"),
      tile(num(s.states.length), s.states.length === 1 ? "State" : "States", s.states.slice(0, 12).join(" ") + (s.states.length > 12 ? " …" : "")),
      tile(num(s.entities.length), "DXCC", s.entities.length <= 3 ? s.entities.join(", ") : null),
      tile(num(s.p2p), "Park to park"),
      tile(fmtDuration(s.minutes), "On the air", fmtUtc(s.first) + " – " + fmtUtc(s.last)),
      tile(s.rate_per_hour !== null && s.rate_per_hour !== undefined ? String(Math.round(s.rate_per_hour)) : "—", "QSOs / hour",
           s.peak_hour ? "best hour: " + s.peak_hour + " QSOs" : null),
      far ? tile(num(far.mi) + " mi", "Farthest", far.call + " · " + (far.state && far.country === "United States" ? far.state : far.country)) : null,
      s.total_km ? tile(num(Math.round(s.total_km * 0.621371)), "Total QSO miles", "avg " + num(Math.round(s.avg_km * 0.621371)) + " mi") : null
    ]);
    var charts = el("div", { "class": "fr-charts" }, [
      s.bands.length ? bars("Bands", s.bands, "band", function (i) { return bandColor(i.band); }) : null,
      s.modes.length ? bars("Modes", s.modes, "mode", function () { return "var(--accent)"; }) : null,
      timeline(s)
    ]);
    var gear = (r.radio || r.antenna || (r.station && r.station.call)) ? el("div", { "class": "fr-gear" }, [
      r.station && r.station.call ? el("div", null, [el("span", { text: "Operator " }), el("b", { text: r.station.call })]) : null,
      r.radio ? el("div", null, [el("span", { text: "Radio " }), el("b", { text: r.radio })]) : null,
      r.antenna ? el("div", null, [el("span", { text: "Antenna " }), el("b", { text: r.antenna })]) : null
    ]) : null;
    return el("section", { "class": "fr-info", "aria-label": "Activation stats" }, [
      el("div", { "class": "fr-info-head" }, [el("h2", { text: "By the numbers" }), validBadge(s.valid)]),
      tiles, charts, gear
    ]);
  }

  /* Great-circle path between two points, as a list of [lat, lon]. */
  function gcPath(a, b, steps) {
    var rad = Math.PI / 180, deg = 180 / Math.PI;
    var lat1 = a[0] * rad, lon1 = a[1] * rad, lat2 = b[0] * rad, lon2 = b[1] * rad;
    var d = 2 * Math.asin(Math.sqrt(Math.pow(Math.sin((lat2 - lat1) / 2), 2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.pow(Math.sin((lon2 - lon1) / 2), 2)));
    if (!d) return [a, b];
    var out = [], prevLon = null;
    for (var i = 0; i <= steps; i++) {
      var f = i / steps, A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
      var x = A * Math.cos(lat1) * Math.cos(lon1) + B * Math.cos(lat2) * Math.cos(lon2);
      var y = A * Math.cos(lat1) * Math.sin(lon1) + B * Math.cos(lat2) * Math.sin(lon2);
      var z = A * Math.sin(lat1) + B * Math.sin(lat2);
      var lat = Math.atan2(z, Math.sqrt(x * x + y * y)) * deg, lon = Math.atan2(y, x) * deg;
      if (prevLon !== null) { while (lon - prevLon > 180) lon -= 360; while (lon - prevLon < -180) lon += 360; }
      prevLon = lon;
      out.push([lat, lon]);
    }
    return out;
  }

  function unwrapLon(lon, ref) {
    while (lon - ref > 180) lon -= 360;
    while (lon - ref < -180) lon += 360;
    return lon;
  }

  /* The contacts map, plus a Replay player: the park blips, then every
     QSO pops up in log order while a UTC clock runs, with long quiet
     gaps squeezed so a whole activation plays in about half a minute. */
  function drawMap(node, controlsNode, r) {
    if (!window.L) { node.replaceWith(el("p", { "class": "muted", text: "The map couldn't load." })); return; }
    var map = L.map(node, { worldCopyJump: true, scrollWheelZoom: false, zoomSnap: 0.25 });
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 16, attribution: "Tiles &copy; Esri"
    }).addTo(map);
    var me = r.station && r.station.lat !== null && r.station.lat !== undefined ? [r.station.lat, r.station.lon] : null;
    var pts = [], places = {}, order = [];

    r.qso_list.forEach(function (q, idx) {
      if (q.lat === null || q.lat === undefined) return;
      var key = q.lat.toFixed(3) + "," + q.lon.toFixed(3);
      if (!places[key]) {
        var ll = [q.lat, me ? unwrapLon(q.lon, me[1]) : q.lon];
        places[key] = { key: key, ll: ll, list: [], path: me ? gcPath(me, ll, 32) : null };
        order.push(places[key]);
      }
      places[key].list.push(q);
    });

    order.forEach(function (p) {
      var q = p.list[0], c = bandColor(q.band);
      if (p.path) p.line = L.polyline(p.path, { color: c, weight: 1.2, opacity: q.approx ? 0.18 : 0.4, interactive: false }).addTo(map);
      pts.push(p.ll);
      var html = p.list.map(function (x) {
        return "<b>" + x.call + "</b> · " + bandLabel(x.band) + " " + x.mode + " · " + fmtUtc(x.utc) +
          (x.p2p ? "<br>P2P " + x.p2p : "");
      }).join("<br>");
      var where = q.state ? q.state + ", USA" : q.country;
      if (q.km !== null && q.km !== undefined) where += " · " + num(Math.round(q.km * 0.621371)) + " mi";
      if (q.approx) where += " (country only)";
      p.radius = Math.min(5 + (p.list.length - 1) * 1.5, 11);
      p.marker = L.circleMarker(p.ll, {
        radius: p.radius, color: c, weight: 2, fillColor: c, fillOpacity: q.approx ? 0.1 : 0.85
      }).bindPopup(html + "<br><span style='color:#93a1b0'>" + where + "</span>").addTo(map);
    });
    var parkMarker = null;
    if (me) {
      var park = (r.parks[0] || {});
      parkMarker = L.marker(me, { icon: L.divIcon({ className: "fr-park-icon", html: "⛺", iconSize: [28, 28], iconAnchor: [14, 14] }),
        title: park.name || "Operating position", zIndexOffset: 1000 })
        .bindPopup("<b>" + (park.ref || "") + "</b> " + (park.name || "") + "<br>" + (r.station.call || "KN0BLE")).addTo(map);
      pts.push(me);
    }
    function fitAll() {
      if (pts.length > 1) map.fitBounds(pts, { padding: [24, 24], maxZoom: 7 });
      else if (pts.length === 1) map.setView(pts[0], 6);
      else map.setView([30, -40], 2);
    }
    fitAll();
    node.addEventListener("click", function () { map.scrollWheelZoom.enable(); }, { once: true });

    if (controlsNode) setupReplay(map, node, controlsNode, r, order, places, parkMarker, me);
  }

  function setupReplay(map, node, bar, r, order, places, parkMarker, me) {
    // Every QSO with a time, in order, with its place on the map.
    var events = [];
    r.qso_list.forEach(function (q) {
      var t = q.utc ? Date.parse(q.utc) : NaN;
      if (isNaN(t)) return;
      var key = q.lat !== null && q.lat !== undefined ? q.lat.toFixed(3) + "," + q.lon.toFixed(3) : null;
      events.push({ q: q, real: t, place: key ? places[key] : null });
    });
    events.sort(function (a, b) { return a.real - b.real; });
    if (events.length < 2) return;

    // Playback time: real gaps, but none longer than ~3x the typical
    // gap (so a dead half hour doesn't stall the show), then scaled.
    var gaps = [];
    for (var i = 1; i < events.length; i++) gaps.push(events[i].real - events[i - 1].real);
    var sorted = gaps.slice().sort(function (a, b) { return a - b; });
    var median = sorted[Math.floor(sorted.length / 2)] || 60000;
    var cap = Math.max(median * 3, 60000);
    var virt = [0];
    for (i = 1; i < events.length; i++) virt.push(virt[i - 1] + Math.min(gaps[i - 1], cap));
    var span = virt[virt.length - 1] || 1;
    var BASE = Math.min(40, Math.max(10, events.length * 0.45)) * 1000;  // ms at 1x
    var LEAD = 1200;   // park blip before the first QSO
    var DRAW = 700;    // ms for a line to draw out
    events.forEach(function (e, k) { e.at = LEAD + virt[k] / span * BASE; });
    order.forEach(function (p) { p.first = Infinity; });
    events.forEach(function (e) { if (e.place && e.at < e.place.first) e.place.first = e.at; });
    var total = LEAD + BASE + DRAW + 400;

    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // ---- controls ----
    var playBtn = el("button", { type: "button", "class": "fr-rp-play", "aria-label": "Replay the activation" }, ["▶ Replay"]);
    var fill = el("span", { "class": "fr-rp-fill" });
    var track = el("div", { "class": "fr-rp-track", role: "slider", tabindex: "0", "aria-label": "Replay position",
                            "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": "100" }, [fill]);
    var speeds = [1, 2, 4], speed = 1;
    var speedBtn = el("button", { type: "button", "class": "fr-rp-speed", "aria-label": "Replay speed", text: "1×" });
    var readout = el("p", { "class": "fr-rp-readout", "aria-live": "off" });
    bar.appendChild(el("div", { "class": "fr-rp-row" }, [playBtn, track, speedBtn]));
    bar.appendChild(readout);

    var hud = L.control({ position: "topright" });
    var hudNode = el("div", { "class": "fr-rp-hud", hidden: true });
    hud.onAdd = function () { return hudNode; };
    hud.addTo(map);

    var pos = total, playing = false, last = 0, raf = 0, prevPos = total;

    // Camera: start close in on the park, then zoom out only as far as
    // the contacts heard so far need, so the map grows with the log.
    var START_ZOOM = 8, flying = false, lastCam = 0;
    function shownPoints(p) {
      var out = me ? [me] : [];
      order.forEach(function (pl) { if (pl.first <= p) out.push(pl.ll); });
      return out;
    }
    function camera(p, animate) {
      var pts = shownPoints(p);
      if (!pts.length) return;
      if (pts.length === 1) {
        if (!animate) map.setView(pts[0], START_ZOOM, { animate: false });
        return;
      }
      var b = L.latLngBounds(pts);
      if (!animate) { map.fitBounds(b, { padding: [30, 30], maxZoom: START_ZOOM, animate: false }); return; }
      if (map.getBounds().pad(-0.08).contains(b)) return;
      var now = performance.now();
      if (flying || now - lastCam < 350) return;
      flying = true; lastCam = now;
      map.once("moveend", function () { flying = false; render(pos, false); });
      map.flyToBounds(b, { padding: [30, 30], maxZoom: START_ZOOM, duration: reduce ? 0 : 0.8, easeLinearity: 0.5 });
    }

    function utcAt(p) {
      if (p <= events[0].at) return events[0].real;
      for (var k = 1; k < events.length; k++) {
        if (p < events[k].at) {
          var a = events[k - 1], b = events[k];
          return a.real + (b.real - a.real) * (p - a.at) / (b.at - a.at);
        }
      }
      return events[events.length - 1].real;
    }

    function pulse(ll, color, big) {
      if (reduce) return;
      var m = L.marker(ll, { interactive: false, keyboard: false, zIndexOffset: 500,
        icon: L.divIcon({ className: "fr-rp-pulse" + (big ? " big" : ""), iconSize: [16, 16], iconAnchor: [8, 8],
                          html: "<i style='--c:" + color + "'></i>" }) }).addTo(map);
      setTimeout(function () { map.removeLayer(m); }, big ? 1600 : 1100);
    }

    function render(p, animate, holdLayers) {
      var shown = 0, states = {}, ents = {}, far = null;
      events.forEach(function (e) {
        if (e.at > p) return;
        shown++;
        if (e.q.state) states[e.q.state] = 1;
        if (e.q.country) ents[e.q.country] = 1;
        if (e.q.km !== null && e.q.km !== undefined && !e.q.approx && (!far || e.q.km > far.km)) far = e.q;
        if (animate && e.at > prevPos && e.place) pulse(e.place.ll, bandColor(e.q.band));
      });
      if (animate && me && prevPos < LEAD * 0.3 && p >= LEAD * 0.3) pulse(me, "#6fd3a8", true);
      if (parkMarker) parkMarker.setOpacity(p >= LEAD * 0.3 ? 1 : 0);
      // Mid-zoom, Leaflet is still scaling the old drawing; redrawing
      // lines now would put them off their dots. Catch up on moveend.
      if (!holdLayers) order.forEach(function (pl) {
        var on = pl.first <= p;
        pl.marker.setStyle({ opacity: on ? 1 : 0, fillOpacity: on ? (pl.list[0].approx ? 0.1 : 0.85) : 0 });
        if (pl.line) {
          var f = on ? Math.min(1, (p - pl.first) / DRAW) : 0;
          var n = Math.max(2, Math.round(f * (pl.path.length - 1)) + 1);
          pl.line.setLatLngs(f > 0 ? pl.path.slice(0, n) : []);
        }
      });
      var done = p >= total;
      fill.style.width = (100 * Math.min(1, p / total)).toFixed(2) + "%";
      track.setAttribute("aria-valuenow", String(Math.round(100 * Math.min(1, p / total))));
      var clock = fmtUtc(new Date(utcAt(p)).toISOString());
      var nStates = Object.keys(states).length, nEnt = Object.keys(ents).length;
      readout.textContent = done && !playing ? "" :
        clock + " · QSO " + shown + " of " + events.length + " · " + nStates + (nStates === 1 ? " state" : " states") +
        (nEnt > 1 ? " · " + nEnt + " DXCC" : "") + (far ? " · farthest " + num(Math.round(far.km * 0.621371)) + " mi" : "");
      hudNode.hidden = done && !playing;
      hudNode.innerHTML = "<b>" + clock + "</b><span>" + shown + " / " + events.length + " QSOs</span>";
      prevPos = p;
    }

    function frame(now) {
      if (!playing) return;
      pos += (now - last) * speed;
      last = now;
      if (pos >= total) { pos = total; playing = false; }
      render(pos, true, flying);
      camera(pos, true);
      playBtn.textContent = playing ? "❚❚ Pause" : "▶ Replay";
      if (playing) raf = requestAnimationFrame(frame);
    }

    function play() {
      if (pos >= total) { pos = 0; prevPos = -1; map.closePopup(); render(0, false); camera(0, false); }
      playing = true; last = performance.now();
      playBtn.textContent = "❚❚ Pause";
      playBtn.setAttribute("aria-label", "Pause the replay");
      raf = requestAnimationFrame(frame);
    }
    function pause() {
      playing = false; cancelAnimationFrame(raf);
      playBtn.textContent = pos >= total ? "▶ Replay" : "▶ Resume";
      playBtn.setAttribute("aria-label", pos >= total ? "Replay the activation" : "Resume the replay");
    }
    playBtn.addEventListener("click", function () {
      if (playing) pause(); else play();
      if (playing && window.innerWidth < 700) node.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    });
    speedBtn.addEventListener("click", function () {
      speed = speeds[(speeds.indexOf(speed) + 1) % speeds.length];
      speedBtn.textContent = speed + "×";
    });
    function seekTo(clientX) {
      var rect = track.getBoundingClientRect();
      var f = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      pos = f * total; prevPos = pos;
      render(pos, false); camera(pos, false);
      if (!playing) pause();
    }
    var dragging = false;
    track.addEventListener("pointerdown", function (e) { dragging = true; track.setPointerCapture(e.pointerId); seekTo(e.clientX); });
    track.addEventListener("pointermove", function (e) { if (dragging) seekTo(e.clientX); });
    track.addEventListener("pointerup", function () { dragging = false; });
    track.addEventListener("keydown", function (e) {
      var step = total / 20;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        pos = Math.min(total, Math.max(0, pos + (e.key === "ArrowRight" ? step : -step))); prevPos = pos;
        render(pos, false); camera(pos, false); if (!playing) pause();
      }
    });
    render(total, false);
  }

  function lightbox(photos) {
    var i = 0;
    var img = el("img", { alt: "" });
    var cap = el("figcaption");
    var dlg = el("dialog", { "class": "fr-lightbox", "aria-label": "Photo" }, [
      el("figure", null, [img, cap]),
      el("button", { "class": "fr-lb-btn fr-lb-close", type: "button", "aria-label": "Close", text: "✕", onclick: function () { dlg.close(); } }),
      photos.length > 1 ? el("button", { "class": "fr-lb-btn fr-lb-prev", type: "button", "aria-label": "Previous photo", text: "‹", onclick: function () { show(i - 1); } }) : null,
      photos.length > 1 ? el("button", { "class": "fr-lb-btn fr-lb-next", type: "button", "aria-label": "Next photo", text: "›", onclick: function () { show(i + 1); } }) : null
    ]);
    dlg.addEventListener("click", function (e) { if (e.target === dlg || e.target.tagName === "FIGURE") dlg.close(); });
    dlg.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") show(i - 1);
      if (e.key === "ArrowRight") show(i + 1);
    });
    var x0 = null;
    dlg.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    dlg.addEventListener("touchend", function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1));
    });
    document.body.appendChild(dlg);
    function show(n) {
      i = (n + photos.length) % photos.length;
      img.src = photos[i].src; img.alt = photos[i].caption || "Photo " + (i + 1);
      cap.textContent = photos[i].caption || "";
    }
    return function open(n) { show(n); if (dlg.showModal) dlg.showModal(); else window.open(photos[n].src); };
  }

  function photoGrid(photos) {
    var open = lightbox(photos);
    return el("ul", { "class": "fr-photos" }, photos.map(function (p, n) {
      return el("li", null, [el("button", { type: "button", "aria-label": "Open photo " + (n + 1) + (p.caption ? ": " + p.caption : ""),
        onclick: function () { open(n); } }, [el("img", { src: p.thumb, alt: p.caption || "", loading: "lazy" })])]);
    }));
  }

  function notes(text) {
    return el("div", { "class": "fr-notes" }, text.split(/\n\s*\n/).map(function (para) {
      var p = el("p");
      para.split("\n").forEach(function (line, k) { if (k) p.appendChild(el("br")); p.appendChild(document.createTextNode(line)); });
      return p;
    }));
  }

  function logTable(qsos) {
    var rows = qsos.map(function (q) {
      return el("tr", null, [
        el("td", { text: q.utc ? q.utc.slice(5, 10).replace("-", "/") + " " + fmtUtc(q.utc) : "" }),
        el("td", { "class": "call", text: q.call }),
        el("td", null, [el("span", { "class": "fr-chip", style: "--c:" + bandColor(q.band), text: bandLabel(q.band) })]),
        el("td", { text: q.mode }),
        el("td", { text: q.state || q.country || "" }),
        el("td", { text: q.km !== null && q.km !== undefined ? num(Math.round(q.km * 0.621371)) : "" }),
        el("td", { text: q.p2p || "" })
      ]);
    });
    return el("details", { "class": "fr-log" }, [
      el("summary", { text: "Full log (" + plural(qsos.length, "QSO") + ")" }),
      el("div", { "class": "fr-table-wrap" }, [el("table", { "class": "fr-table" }, [
        el("thead", null, [el("tr", null, ["UTC", "Call", "Band", "Mode", "Where", "Miles", "P2P"].map(function (h) { return el("th", { scope: "col", text: h }); }))]),
        el("tbody", null, rows)
      ])])
    ]);
  }

  function legend(qsos) {
    var seen = [];
    qsos.forEach(function (q) { if (q.band && seen.indexOf(q.band) < 0) seen.push(q.band); });
    return el("div", { "class": "fr-legend", "aria-hidden": "true" }, seen.map(function (b) {
      return el("span", null, [el("i", { style: "background:" + bandColor(b) }), bandLabel(b)]);
    }).concat([el("span", null, ["⛺ operating position"])]));
  }

  function renderReport(root) {
    var id = decodeURIComponent(location.pathname.replace(/^\/field\/?/, "").replace(/\/$/, ""));
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) { location.replace("/field/"); return; }
    getJSON("/field/api/report/" + encodeURIComponent(id) + ".json").then(function (r) {
      document.title = r.title + " — KN0BLE Field Reports";
      root.innerHTML = "";
      var park = r.parks[0] || {};
      root.appendChild(el("a", { "class": "fr-back", href: "/field/", text: "← All field reports" }));
      root.appendChild(el("h1", { "class": "fr-title", text: r.title }));
      var sub = el("p", { "class": "fr-sub" });
      r.parks.forEach(function (p) {
        sub.appendChild(el("span", null, [
          el("a", { "class": "fr-park-ref", href: "https://pota.app/#/park/" + encodeURIComponent(p.ref), target: "_blank", rel: "noopener", text: p.ref }),
          p.name && p.name !== r.title ? " " + p.name : ""
        ]));
      });
      sub.appendChild(el("span", { text: fmtDate(r.first) }));
      if (park.location) sub.appendChild(el("span", { text: park.location }));
      root.appendChild(sub);

      root.appendChild(infographic(r));

      var mapNode = el("div", { "class": "fr-map", id: "fr-map", role: "region", "aria-label": "Map of contacts" });
      var replayBar = el("div", { "class": "fr-replay" });
      var located = r.stats.located, total = r.stats.qsos;
      root.appendChild(el("section", { "class": "fr-section" }, [
        el("h2", { text: "Who heard me" }), mapNode, replayBar, legend(r.qso_list),
        el("p", { "class": "fr-map-note muted", text: (located < total ? (total - located) + " contact" + (total - located === 1 ? " has" : "s have") + " no location. " : "") +
          "Hollow dots are placed by country only. Tap a dot for the call." })
      ]));
      if (r.photo_list.length) root.appendChild(el("section", { "class": "fr-section" }, [el("h2", { text: "Photos" }), photoGrid(r.photo_list)]));
      if (r.notes) root.appendChild(el("section", { "class": "fr-section card" }, [el("h2", { text: "The write-up" }), notes(r.notes)]));
      root.appendChild(el("section", { "class": "fr-section" }, [logTable(r.qso_list)]));
      drawMap(mapNode, replayBar, r);
    }).catch(function (e) {
      root.innerHTML = "";
      root.appendChild(el("a", { "class": "fr-back", href: "/field/", text: "← All field reports" }));
      root.appendChild(el("p", { "class": "fr-empty", text: e && e.status === 404
        ? "That field report isn't here (it may not be published yet)."
        : "Couldn't load this field report right now. Try again in a minute." }));
    });
  }

  window.FieldReports = { renderList: renderList, renderReport: renderReport, _gcPath: gcPath };
})();
