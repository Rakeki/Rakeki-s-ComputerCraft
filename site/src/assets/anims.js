// Plays the display monitor's animations (animations/*.lua) in the browser:
// runs the display's own anim.lua in fengari, the same code the computer
// uses, paints every frame for a monitor-sized screen and plays them on a
// CC.Screen at the animation's own speed.
(function () {
  const FENGARI = "https://cdn.jsdelivr.net/npm/fengari-web@0.1.4/dist/fengari-web.js";
  const HEX = { 0: "white", 1: "orange", 2: "magenta", 3: "lightBlue", 4: "yellow", 5: "lime", 6: "pink", 7: "gray", 8: "lightGray", 9: "cyan", a: "purple", b: "blue", c: "brown", d: "green", e: "red", f: "black" };
  const CHARS = { "\u0001": "♫" }; // CC's note character (14), marked by the Lua side

  let fengariReady = null;
  function loadFengari() {
    if (window.fengari) return Promise.resolve(window.fengari);
    if (!fengariReady) {
      fengariReady = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = FENGARI;
        s.onload = () => resolve(window.fengari);
        s.onerror = () => reject(new Error("Couldn't load the Lua runner (fengari)."));
        document.head.append(s);
      });
    }
    return fengariReady;
  }

  // Every frame as text: length, frame time, title, palette, then a line per
  // row ("text\tfg\tbg\tmask"). Characters a browser can't show from CC's
  // font become spaces; the note, \1. CC's 2 x 3 block characters go in the
  // mask (64 + which pixels, "." for none) and are painted on a canvas on top.
  const LUA = `
local anim = assert(load(ANIM_SOURCE, "=anim"))()
local a, err = anim.load(SOURCE, NAME)
if not a then error(err, 0) end
local bad = "[%z" .. string.char(1) .. "-" .. string.char(31) .. string.char(127) .. "-" .. string.char(255) .. "]"
local note = string.char(14)
local pal = {}
for k, v in pairs(a.palette or {}) do pal[#pal + 1] = ("%s=%06x"):format(k, v) end
local out = { tostring(a.length), tostring(a.frameTime), a.title, table.concat(pal, ",") }
-- CC's 2 x 3 block characters (128-159): which pixels each one draws, and
-- for the text underneath a whole cell of whichever colour covers more of it
local function blocks(row)
  local text, fg, bg = row[1], row[2], row[3]
  if not text:find("[" .. string.char(128) .. "-" .. string.char(159) .. "]") then return text, bg, "" end
  local t, b, m = {}, {}, {}
  for i = 1, #text do
    local n, c = text:byte(i), bg:sub(i, i)
    if n >= 128 and n <= 159 then
      local bits, on = n - 128, 0
      for _ = 1, 5 do on = on + bits % 2; bits = math.floor(bits / 2) end
      if on >= 3 then c = fg:sub(i, i) end
      t[i], m[i] = " ", string.char(64 + n - 128)
    else
      t[i], m[i] = text:sub(i, i), "."
    end
    b[i] = c
  end
  return table.concat(t), table.concat(b), table.concat(m)
end
for t = 1, a.length do
  for _, row in ipairs(anim.frame(a, t, W, H)) do
    local text, bg, mask = blocks(row)
    text = text:gsub(bad, function(c) return c == note and string.char(1) or " " end)
    out[#out + 1] = text .. "\\t" .. row[2] .. "\\t" .. row[3] .. "\\t" .. mask .. "\\t" .. bg
  end
end
return table.concat(out, "\\n")`;

  const sources = {};
  const text = (url) => (sources[url] ||= fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.text(); }));

  async function frames(root, file, name, W, H) {
    const [animSource, source] = await Promise.all([text(`${root}computers/display-monitor/anim.lua`), text(`${root}animations/${file}`)]);
    const { lua, lauxlib, lualib, to_luastring } = await loadFengari();
    const L = lauxlib.luaL_newstate();
    lualib.luaL_openlibs(L);
    const set = (k, v) => { lua.lua_pushstring(L, to_luastring(v)); lua.lua_setglobal(L, to_luastring(k)); };
    set("ANIM_SOURCE", animSource); set("SOURCE", source); set("NAME", name);
    lua.lua_pushinteger(L, W); lua.lua_setglobal(L, to_luastring("W"));
    lua.lua_pushinteger(L, H); lua.lua_setglobal(L, to_luastring("H"));
    if (lauxlib.luaL_dostring(L, to_luastring(LUA)) !== 0) throw new Error(lua.lua_tojsstring(L, -1));
    const lines = lua.lua_tojsstring(L, -1).split("\n");
    const length = Number(lines[0]), frameTime = Number(lines[1]), title = lines[2], rows = lines.slice(4);
    const palette = {}; // the animation's own shades: CC colour name -> #rrggbb
    for (const p of lines[3] ? lines[3].split(",") : []) { const [k, v] = p.split("="); palette[HEX[k]] = `#${v}`; }
    const out = [];
    for (let t = 0; t < length; t++) out.push(rows.slice(t * H, (t + 1) * H).map((l) => l.split("\t")));
    const blocky = rows.some((l) => /[^.\t]/.test(l.split("\t")[3] || ""));
    return { frames: out, frameTime, title, palette, blocky };
  }

  // Plays animations/<file> in a <pre>. A 3 x 2 monitor's size unless told.
  async function mount(pre, { root = "./", file, name, w = 57, h = 24 }) {
    const s = new CC.Screen(w, h, pre);
    s.put(2, 2, "Loading...", "lightGray"); s.render();
    let anim;
    try {
      anim = await frames(root, file, name || file.replace(/\.lua$/, ""), w, h);
    } catch (e) {
      s.clear(); s.put(2, 2, "Can't play this one:", "red");
      String(e.message || e).match(new RegExp(`.{1,${w - 2}}`, "g")).slice(0, h - 3).forEach((l, i) => s.put(2, 4 + i, l, "white"));
      s.render();
      return s;
    }
    s.palette = anim.palette;
    const colourOf = (k) => (anim.palette && anim.palette[HEX[k]]) || CC.PALETTE[HEX[k]] || CC.PALETTE.black;
    // Block characters: a canvas of 2 x 3 pixels a cell laid over the text
    let canvas = null;
    if (anim.blocky) {
      canvas = document.createElement("canvas");
      canvas.width = w * 2; canvas.height = h * 3;
      canvas.style.cssText = "position:absolute;image-rendering:pixelated;pointer-events:none";
      pre.style.position = "relative";
      pre.append(canvas);
    }
    const paintBlocks = (rows) => {
      if (!canvas.isConnected) pre.append(canvas); // render() replaces the text, and the canvas with it
      const box = document.createRange(); box.selectNodeContents(pre);
      const r0 = pre.getBoundingClientRect();
      const tb = [...pre.childNodes].filter((n) => n !== canvas).reduce((b, n) => {
        const rr = (n.getBoundingClientRect ? n : (box.selectNode(n), box)).getBoundingClientRect();
        return rr.width ? { l: Math.min(b.l, rr.left), t: Math.min(b.t, rr.top), r: Math.max(b.r, rr.right), b: Math.max(b.b, rr.bottom) } : b;
      }, { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity });
      Object.assign(canvas.style, { left: `${tb.l - r0.left + pre.scrollLeft - pre.clientLeft}px`, top: `${tb.t - r0.top - pre.clientTop}px`,
        width: `${tb.r - tb.l}px`, height: `${tb.b - tb.t}px` });
      const g = canvas.getContext("2d");
      g.clearRect(0, 0, canvas.width, canvas.height);
      rows.forEach(([txt, fg, bg, mask], r) => {
        for (let c = 0; c < w; c++) {
          const m = mask && mask[c];
          if (!m || m === ".") {
            if ((txt[c] || " ") !== " ") continue; // a character: the text shows through
            g.fillStyle = colourOf(bg[c]); g.fillRect(c * 2, r * 3, 2, 3);
            continue;
          }
          const bits = m.charCodeAt(0) - 64;
          for (let i = 0; i < 6; i++) {
            g.fillStyle = colourOf(i < 5 && (bits >> i) & 1 ? fg[c] : bg[c]);
            g.fillRect(c * 2 + (i % 2), r * 3 + Math.floor(i / 2), 1, 1);
          }
        }
      });
    };
    let t = 0;
    const draw = () => {
      const rows = anim.frames[t];
      s.clear();
      rows.forEach(([txt, fg, , , cellBg], r) => {
        for (let c = 0; c < w; c++) s.put(c + 1, r + 1, CHARS[txt[c]] || txt[c] || " ", HEX[fg[c]] || "white", HEX[cellBg[c]] || "black");
      });
      s.render();
      if (canvas) paintBlocks(rows);
      t = (t + 1) % anim.frames.length;
    };
    draw();
    setInterval(draw, Math.max(50, anim.frameTime * 1000));
    return s;
  }

  window.Anims = { mount };
})();
