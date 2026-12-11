-- The CHOSENARCHITECT banner: tall orange letters on a white band across a
-- light blue screen. The letters are strokes in a condensed font, sized to
-- the monitor it's on and drawn with CC's 2 x 3 block characters, so the
-- curves stay smooth at any size. Sets its own shades of blue and orange.

local TEXT = "CHOSENARCHITECT"
local BG, BAND, INK = "3", "0", "1" -- light blue, white, orange (shades below)
local PALETTE = { ["3"] = 0xB4D5DF, ["0"] = 0xF0F0F0, ["1"] = 0xFF5500 }
local CELL_W, CELL_H = 6, 9 -- a character's size in the font's pixels
local SUB_W, SUB_H = 3, 3 -- one of its 2 x 3 block pixels
local LETTER_W = 0.39 -- a letter's width, as a share of its height
local WIDE = { A = 0.52 } -- letters wider than that (I is just one stroke)
local GAP = 0.11 -- space between letters, as a share of the height
local STROKE = 0.125 -- line thickness, as a share of the height
local FILL_W = 0.88 -- the text spans at most this much of the screen's width
local FILL_H = 0.42 -- and at most this much of its height
local BAND_H = 1.55 -- the white band is this many times the letters' height
local ARC_STEPS = 10 -- straight pieces per quarter circle

---------------------------------------------------------------- letters

local PI = math.pi

-- points round a circle, angles in radians (0 right, PI / 2 down)
local function arc(pts, cx, cy, r, a0, a1)
  local n = math.max(2, math.ceil(math.abs(a1 - a0) / (PI / 2) * ARC_STEPS))
  for i = 0, n do
    local a = a0 + (a1 - a0) * i / n
    pts[#pts + 1] = { cx + r * math.cos(a), cy + r * math.sin(a) }
  end
  return pts
end

-- Each letter is a list of lines (each a list of points) through the middle
-- of its strokes, in a box l..l+w across and t..t+h down.
local GLYPHS = {
  H = function(l, t, w, h)
    return { { { l, t }, { l, t + h } }, { { l + w, t }, { l + w, t + h } }, { { l, t + 0.47 * h }, { l + w, t + 0.47 * h } } }
  end,
  E = function(l, t, w, h)
    return { { { l + w, t }, { l, t }, { l, t + h }, { l + w, t + h } }, { { l, t + 0.47 * h }, { l + 0.85 * w, t + 0.47 * h } } }
  end,
  N = function(l, t, w, h)
    return { { { l, t + h }, { l, t }, { l + w, t + h }, { l + w, t } } }
  end,
  A = function(l, t, w, h)
    return { { { l, t + h }, { l + 0.38 * w, t }, { l + 0.62 * w, t }, { l + w, t + h } },
      { { l + 0.1 * w, t + 0.72 * h }, { l + 0.9 * w, t + 0.72 * h } } }
  end,
  T = function(l, t, w, h)
    return { { { l, t }, { l + w, t } }, { { l + w / 2, t }, { l + w / 2, t + h } } }
  end,
  I = function(l, t, w, h)
    return { { { l + w / 2, t }, { l + w / 2, t + h } } }
  end,
  O = function(l, t, w, h)
    local r = w / 2
    local p = arc({}, l + r, t + r, r, PI, 2 * PI)
    arc(p, l + r, t + h - r, r, 0, PI)
    p[#p + 1] = p[1]
    return { p }
  end,
  C = function(l, t, w, h)
    local r = w / 2
    local p = { { l + w, t + r + 0.07 * h } }
    arc(p, l + r, t + r, r, 2 * PI, PI)
    arc(p, l + r, t + h - r, r, PI, 0)
    p[#p + 1] = { l + w, t + h - r - 0.07 * h }
    return { p }
  end,
  S = function(l, t, w, h)
    local r = w / 2
    local p = { { l + w, t + r + 0.06 * h } }
    arc(p, l + r, t + r, r, 2 * PI, PI)
    p[#p + 1] = { l, t + 0.34 * h }
    p[#p + 1] = { l + w, t + 0.64 * h }
    arc(p, l + r, t + h - r, r, 0, PI)
    p[#p + 1] = { l, t + h - r - 0.06 * h }
    return { p }
  end,
  R = function(l, t, w, h)
    local r = math.min(w / 2, 0.25 * h)
    local mid = t + 0.5 * h
    local p = { { l, t + h }, { l, t } }
    arc(p, l + w - r, t + r, r, -PI / 2, 0)
    arc(p, l + w - r, mid - r, r, 0, PI / 2)
    p[#p + 1] = { l, mid }
    local leg = arc({}, l + w - r, mid + r, r, -PI / 2, 0)
    leg[#leg + 1] = { l + w, t + h }
    return { p, leg }
  end,
}

---------------------------------------------------------------- layout

-- every stroke piece { x1, y1, x2, y2 } and each letter's box, for a screen
-- physW x physH font pixels across and down
local function layout(physW, physH)
  local function widthOf(ch) return ch == "I" and STROKE or WIDE[ch] or LETTER_W end
  local per = (#TEXT - 1) * GAP -- the text's width / its height
  for ch in TEXT:gmatch(".") do per = per + widthOf(ch) end
  local h = math.min(FILL_W * physW / per, FILL_H * physH)
  local s = STROKE * h
  local x = (physW - per * h) / 2
  local top = (physH - h) / 2
  local letters = {}
  for ch in TEXT:gmatch(".") do
    local lw = widthOf(ch) * h
    local lines = GLYPHS[ch](x + s / 2, top + s / 2, lw - s, h - s)
    local segs = {}
    for _, line in ipairs(lines) do
      for i = 1, #line - 1 do
        segs[#segs + 1] = { line[i][1], line[i][2], line[i + 1][1], line[i + 1][2] }
      end
    end
    letters[#letters + 1] = { x0 = x, x1 = x + lw, segs = segs }
    x = x + lw + GAP * h
  end
  local bandH = BAND_H * h
  return { letters = letters, top = top, bottom = top + h, half = s / 2,
    bandTop = (physH - bandH) / 2, bandBottom = (physH + bandH) / 2 }
end

-- how far px, py is from the stroke piece, along each way (squared, scaled)
local function near(seg, px, py, hx, hy)
  local x1, y1, x2, y2 = seg[1], seg[2], seg[3], seg[4]
  local dx, dy = x2 - x1, y2 - y1
  local len = dx * dx + dy * dy
  local u = 0
  if len > 0 then u = math.max(0, math.min(1, ((px - x1) * dx + (py - y1) * dy) / len)) end
  local ex, ey = (px - (x1 + u * dx)) / hx, (py - (y1 + u * dy)) / hy
  return ex * ex + ey * ey <= 1
end

local function colourAt(lay, px, py)
  if py < lay.bandTop or py > lay.bandBottom then return BG end
  local half = lay.half
  if py >= lay.top - half and py <= lay.bottom + half then
    -- never thinner than one block pixel, so small screens still show it
    local hx, hy = math.max(half, SUB_W / 2 + 0.05), math.max(half, SUB_H / 2 + 0.05)
    for _, l in ipairs(lay.letters) do
      if px >= l.x0 - hx and px <= l.x1 + hx then
        for _, seg in ipairs(l.segs) do
          if near(seg, px, py, hx, hy) then return INK end
        end
      end
    end
  end
  return BAND
end

---------------------------------------------------------------- drawing

-- A character from its six block pixels (top left, top right, ... bottom
-- right). CC's block characters are 128 + one bit per pixel but the bottom
-- right one, which always shows the background.
local function cell(px)
  local bg = px[6]
  local fg = bg
  for i = 1, 5 do
    if px[i] ~= bg then fg = px[i] end
  end
  local bits = 0
  for i = 1, 5 do
    if px[i] == fg and fg ~= bg then bits = bits + 2 ^ (i - 1) end
  end
  if bits == 0 then return " ", bg, bg end
  return string.char(128 + bits), fg, bg
end

local function draw(_, w, h)
  local lay = layout(w * CELL_W, h * CELL_H)
  local rows = {}
  local px = {}
  for r = 1, h do
    local text, fg, bg = {}, {}, {}
    for c = 1, w do
      local i = 0
      for sy = 0, 2 do
        for sx = 0, 1 do
          i = i + 1
          px[i] = colourAt(lay, (c - 1) * CELL_W + (sx + 0.5) * SUB_W, (r - 1) * CELL_H + (sy + 0.5) * SUB_H)
        end
      end
      text[c], fg[c], bg[c] = cell(px)
    end
    rows[r] = { table.concat(text), table.concat(fg), table.concat(bg) }
  end
  return rows
end

return {
  title = "ChosenArchitect banner",
  frameTime = 1,
  length = 1,
  palette = PALETTE,
  draw = draw,
}
