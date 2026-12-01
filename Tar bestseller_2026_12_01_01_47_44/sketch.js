let balls = [];
let ripples = [];
let motes = [];
let labels = []; // 鳴った音の名前(ボールの上にふわっと出る)
let audioCtx = null;
let soundEnabled = false;
let masterGain = null;
let reverbIn = null;
let padGain = null;
let chimes = 0; // 鳴らした音の数

const MAX_BALLS = 24; // プレイヤーが増やせる上限
const AUTO_LIMIT = 10; // 壁に当たって自動で増えるのは、ここまで
const MAX_WALL_HITS = 2; // 壁に当たれる回数(これを超えると消える)
const MAX_THROW_SPEED = 7; // 投げたときの最高速度

// ---- 世界観(テーマ) ----
// 夜のクリスタルボウル(光る宝石のようなボール)
// 色の順番は音色(TIMBRES)の順番と対応しています
const THEMES = [
  {
    name: "NIGHT",
    bg1: [10, 22, 30],
    bg2: [22, 48, 58],
    text: [150, 186, 192],
    mote: [190, 225, 230],
    glow: true,
    palette: [
      [120, 222, 214], // アクアマリン  = CRYSTAL
      [175, 150, 235], // アメジスト    = BELL
      [244, 172, 196], // ローズクォーツ = GLASS
      [246, 214, 140], // シトリン      = SWELL
      [104, 150, 235], // サファイア    = DEEP
      [214, 228, 246], // ムーンストーン = SHIMMER
    ],
  },
];
let themeIndex = 0;

// ---- 音の設計 ----
// A=444Hz 調律(このとき C5 = 528Hz)。C4 = 264Hz を基準にする
const BASE_C = 264;

// 癒やし系アンビエントのコード進行(C4からの半音数)
// Cmaj9 → Am9 → Fmaj7#11 → G6/9 → Em9 → Dm9 → (くり返し)
// col: そのコードのイメージカラー(背景の光や表示に使う) / label: 構成音の名前
const CHORDS = [
  {
    name: "Cmaj9",
    notes: [0, 4, 7, 11, 14],
    label: "C · E · G · B · D",
    col: [120, 222, 214],
  },
  {
    name: "Am9",
    notes: [-3, 0, 4, 7, 11],
    label: "A · C · E · G · B",
    col: [175, 150, 235],
  },
  {
    name: "Fmaj7#11",
    notes: [-7, -3, 0, 4, 11],
    label: "F · A · C · E · B",
    col: [244, 172, 196],
  },
  {
    name: "G6/9",
    notes: [-5, -1, 2, 4, 9],
    label: "G · B · D · E · A",
    col: [246, 214, 140],
  },
  {
    name: "Em9",
    notes: [-8, -5, -1, 2, 6],
    label: "E · G · B · D · F#",
    col: [104, 150, 235],
  },
  {
    name: "Dm9",
    notes: [2, 5, 9, 12, 16],
    label: "D · F · A · C · E",
    col: [214, 228, 246],
  },
];
const CHORD_MS = 10000; // 1つのコードの長さ
let chordIndex = 0;
let currentChord = CHORDS[0];
let nextChordAt = 0;
let chordFlash = 0; // コードが変わった瞬間に1になり、だんだん0に戻る
let tintCol = [120, 222, 214]; // 背景の光の色(コードの色にゆっくり追いつく)

// 音色(ボールの色ごとに、はっきり違う音になる)
// partials: [倍数, 音量] / attack: 立ち上がり(秒) / dur: 響く長さ(秒)
// spread: 倍音のゆらぎ(セント) / oct: オクターブのずらし
const TIMBRES = [
  {
    name: "CRYSTAL", // 透きとおったクリスタルボウル
    partials: [
      [1, 1],
      [2, 0.5],
      [3, 0.3],
      [4, 0.18],
      [5, 0.1],
      [6, 0.06],
    ],
    attack: 0.06,
    dur: 6,
    spread: 2,
    oct: 0,
    gain: 1,
  },
  {
    name: "BELL", // 金属的な鐘(非整数倍音)
    partials: [
      [1, 1],
      [2.76, 0.5],
      [5.4, 0.28],
      [8.93, 0.14],
    ],
    attack: 0.004,
    dur: 5,
    spread: 1,
    oct: 0,
    gain: 0.9,
  },
  {
    name: "GLASS", // 短くてコツンとしたグラス
    partials: [
      [1, 1],
      [2, 0.3],
      [3, 0.12],
    ],
    attack: 0.008,
    dur: 2.2,
    spread: 1,
    oct: 0,
    gain: 1.1,
  },
  {
    name: "SWELL", // ゆっくり膨らんで消えるパッド
    partials: [
      [1, 1],
      [2, 0.25],
    ],
    attack: 0.6,
    dur: 5.5,
    spread: 4,
    oct: 0,
    gain: 1,
  },
  {
    name: "DEEP", // 低くて長い、ゴングのような響き
    partials: [
      [1, 1],
      [2, 0.6],
      [3, 0.25],
      [4, 0.1],
    ],
    attack: 0.1,
    dur: 8,
    spread: 3,
    oct: -1,
    gain: 1.3,
  },
  {
    name: "SHIMMER", // きらきらしたゆらぎ
    partials: [
      [1, 0.6],
      [2, 0.5],
      [3, 0.5],
      [4, 0.4],
      [6, 0.3],
    ],
    attack: 0.02,
    dur: 3.5,
    spread: 8,
    oct: 0,
    gain: 0.8,
  },
];
let selectedType = 0; // 次に置くボールの種類

// 操作中のボール
let held = null;
let dragged = false;
let pressX = 0;
let pressY = 0;

function setup() {
  let c = createCanvas(windowWidth, windowHeight);
  // 指で操作してもページがスクロールしないようにする
  c.style("touch-action", "none");
  balls.push(new Ball(width / 2, height / 2));

  // ふわふわ漂う光の粒
  for (let i = 0; i < 30; i++) {
    motes.push({
      x: random(width),
      y: random(height),
      r: random(1.2, 3),
      vx: random(-0.15, 0.15),
      vy: random(-0.3, -0.05),
      ph: random(TWO_PI),
    });
  }
}

function draw() {
  drawBackground();
  drawMotes();

  updateChord();

  // 波紋(ボールの後ろ)
  for (let r of ripples) {
    r.update();
    r.display();
  }
  ripples = ripples.filter((r) => r.alpha > 0);

  updateHeld();

  for (let ball of balls) {
    ball.move();
  }
  handleCollisions();
  for (let ball of balls) {
    ball.display();
  }
  drawLabels();

  // 消えたボールを取り除く
  balls = balls.filter((b) => !b.dead);

  // 全部消えたら新しい1個を出す
  if (balls.length === 0) {
    balls.push(new Ball(width / 2, height / 2));
  }

  drawUI();
}

// ---- 見た目 ----

function rgba(c, a) {
  return (
    "rgba(" +
    round(c[0]) +
    "," +
    round(c[1]) +
    "," +
    round(c[2]) +
    "," +
    a +
    ")"
  );
}

function mixRGB(c, target, k) {
  return [
    c[0] + (target[0] - c[0]) * k,
    c[1] + (target[1] - c[1]) * k,
    c[2] + (target[2] - c[2]) * k,
  ];
}

function drawBackground() {
  let th = THEMES[themeIndex];
  let ctx = drawingContext;
  ctx.save();
  let g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, rgba(th.bg1, 1));
  g.addColorStop(1, rgba(th.bg2, 1));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  // コードの色の光が、背景にゆっくり広がる(コードが変わると色が溶けて変わる)
  tintCol = mixRGB(tintCol, currentChord.col, 0.02);
  let R = max(width, height) * 0.75;
  let glow = ctx.createRadialGradient(
    width / 2,
    height * 0.3,
    0,
    width / 2,
    height * 0.3,
    R
  );
  glow.addColorStop(0, rgba(tintCol, 0.2 + 0.18 * chordFlash));
  glow.addColorStop(1, rgba(tintCol, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function drawMotes() {
  let th = THEMES[themeIndex];
  noStroke();
  for (let m of motes) {
    m.x += m.vx;
    m.y += m.vy;
    if (m.y < -5) m.y = height + 5;
    if (m.x < -5) m.x = width + 5;
    if (m.x > width + 5) m.x = -5;
    let a = (th.glow ? 90 : 70) * (0.5 + 0.5 * sin(frameCount * 0.02 + m.ph));
    fill(th.mote[0], th.mote[1], th.mote[2], a);
    circle(m.x, m.y, m.r * 2);
  }
}

function swatchPos(i) {
  return { x: width / 2 + (i - (TIMBRES.length - 1) / 2) * 44, y: height - 92 };
}

function drawUI() {
  let th = THEMES[themeIndex];
  noStroke();
  fill(th.text[0], th.text[1], th.text[2]);

  textSize(13);
  textAlign(LEFT);
  text("CHIMES : " + chimes, 20, 35);
  text("TOUCHLESS", 20, 55);

  textAlign(RIGHT);
  text("BALLS : " + balls.length + " / " + MAX_BALLS, width - 20, 35);

  drawResetButton();
  drawStartHint();

  // 色(音色)えらび
  for (let i = 0; i < TIMBRES.length; i++) {
    let p = swatchPos(i);
    let c = th.palette[i];
    let sel = i === selectedType;
    let r = sel ? 17 : 13;

    if (th.glow) {
      drawingContext.save();
      let h = drawingContext.createRadialGradient(p.x, p.y, 2, p.x, p.y, r * 2);
      h.addColorStop(0, rgba(c, sel ? 0.45 : 0.22));
      h.addColorStop(1, rgba(c, 0));
      drawingContext.fillStyle = h;
      drawingContext.beginPath();
      drawingContext.arc(p.x, p.y, r * 2, 0, Math.PI * 2);
      drawingContext.fill();
      drawingContext.restore();
    }

    noStroke();
    fill(c[0], c[1], c[2], sel ? 255 : 170);
    circle(p.x, p.y, r * 2);

    if (sel) {
      noFill();
      stroke(th.text[0], th.text[1], th.text[2], 200);
      strokeWeight(1.5);
      circle(p.x, p.y, r * 2 + 8);
      noStroke();
    }
  }

  fill(th.text[0], th.text[1], th.text[2]);
  textAlign(CENTER);
  textSize(11);
  text("SOUND : " + TIMBRES[selectedType].name, width / 2, height - 62);
  textSize(12);
  text("PICK A COLOR  ·  TAP TO ADD  ·  DRAG A BALL", width / 2, height - 35);
}

// ---- 鳴った音の表示 ----

const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];

// 周波数 → 音の名前(A=444Hz 調律)
function noteName(f) {
  let m = Math.round(69 + 12 * Math.log2(f / 444));
  return NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
}

// 鳴った音の名前を出す。自分が鳴らした音(mine)は、大きく出て、波紋も追加される
function addNoteLabel(ball, f) {
  let big = ball.mine > 0;
  let c = mixRGB(ball.rgb, [255, 255, 255], 0.45);
  let life = big ? 110 : 60;
  labels.push({
    x: constrain(ball.x, 30, width - 30),
    y: ball.y - ball.size / 2 - 10,
    text: (big ? "♪ " : "") + noteName(f),
    sub: big ? currentChord.name : null, // 自分のボールだけ、いま鳴っているコード名も出す
    col: c,
    life: life,
    max: life,
    big: big,
  });
  if (labels.length > 40) labels.shift();
  if (big)
    ripples.push(
      new Ripple(ball.x, ball.y, ball.rgb, ball.size, 2.4, 1.7, 190)
    );
}

function drawLabels() {
  noStroke();
  textAlign(CENTER, CENTER);
  for (let l of labels) {
    l.life--;
    l.y -= l.big ? 0.8 : 0.5;
    let k = l.life / l.max;
    textSize(l.big ? 24 : 14);
    textStyle(l.big ? BOLD : NORMAL);
    fill(
      l.col[0],
      l.col[1],
      l.col[2],
      255 * min(1, k * 1.6) * (l.big ? 1 : 0.75)
    );
    text(l.text, l.x, l.y);
    if (l.sub) {
      // 音の名前の下に、いま鳴っているコード名を小さく添える
      textStyle(NORMAL);
      textSize(13);
      text(l.sub, l.x, l.y + 22);
    }
  }
  textStyle(NORMAL);
  labels = labels.filter((l) => l.life > 0);
  textAlign(LEFT, BASELINE);
}

// ---- リセットボタン ----

function resetRect() {
  return { x: width - 112, y: 48, w: 92, h: 30 };
}

function overReset(px, py) {
  let r = resetRect();
  return (
    px > r.x - 6 && px < r.x + r.w + 6 && py > r.y - 6 && py < r.y + r.h + 6
  );
}

function drawResetButton() {
  let th = THEMES[themeIndex];
  let r = resetRect();
  let hover = overReset(mouseX, mouseY);

  noStroke();
  fill(th.text[0], th.text[1], th.text[2], hover ? 60 : 28);
  rect(r.x, r.y, r.w, r.h, 15);

  noFill();
  stroke(th.text[0], th.text[1], th.text[2], hover ? 255 : 190);
  strokeWeight(1.2);
  rect(r.x, r.y, r.w, r.h, 15);

  noStroke();
  fill(th.text[0], th.text[1], th.text[2]);
  textAlign(CENTER, CENTER);
  textSize(12);
  text("↺  RESET", r.x + r.w / 2, r.y + r.h / 2 + 1);
  textAlign(LEFT, BASELINE);
}

// 最初の状態(ボール1個・コードの最初)にもどす
function resetGame() {
  held = null;
  dragged = false;
  balls = [];
  ripples = [];
  labels = [];
  chimes = 0;

  // コード進行も最初(Cmaj9)から
  chordIndex = 0;
  currentChord = CHORDS[0];
  nextChordAt = 0; // 次のフレームで、音がオンなら最初のコードが鳴りなおす
  chordFlash = 1;

  let nb = new Ball(width / 2, height / 2);
  balls.push(nb);
  ripples.push(new Ripple(width / 2, height / 2, nb.rgb, 40, 3, 2.5, 160));
  playSound(nb, 0.5);
}

// ---- 音が始まる前のヒント ----

function drawStartHint() {
  chordFlash *= 0.96; // コードが変わった瞬間の光が、だんだん落ち着く
  if (soundEnabled) return;

  let th = THEMES[themeIndex];
  noStroke();
  fill(th.text[0], th.text[1], th.text[2], 120 + 100 * sin(frameCount * 0.06));
  textAlign(CENTER, BASELINE);
  textSize(12);
  text("TAP ANYWHERE TO START THE SOUND", width / 2, 52);
}

// 波紋
class Ripple {
  constructor(x, y, rgb, size, speed = 1.6, fade = 2.2, alpha0 = 150) {
    this.x = x;
    this.y = y;
    this.rgb = rgb;
    this.r = size * 0.5;
    this.speed = speed;
    this.fade = fade;
    this.alpha = alpha0;
  }

  update() {
    this.r += this.speed;
    this.alpha -= this.fade;
  }

  display() {
    noFill();
    stroke(this.rgb[0], this.rgb[1], this.rgb[2], max(this.alpha, 0));
    strokeWeight(2);
    circle(this.x, this.y, this.r * 2);
  }
}

class Ball {
  constructor(x, y, type) {
    this.x = x;
    this.y = y;

    this.size = random(65, 100);

    this.vx = 0;
    this.vy = 0;
    this.moving = false;

    // ふだんの(ゆっくりな)速さ
    this.cruise = random(1.3, 2.0);

    // 色 = 音色。大きいボールほど低い音、小さいボールほど高い音
    this.type = type === undefined ? floor(random(TIMBRES.length)) : type;
    this.sizeOct = this.size >= 88 ? 0 : this.size >= 76 ? 1 : 2;
    this.slot = floor(random(5)); // お気に入りの構成音

    this.bounceReady = true;

    this.wallHits = 0;
    this.fading = false;
    this.alpha = 255;
    this.dead = false;
    this.grabbed = false;

    this.chimeCool = 0; // 連続で鳴りすぎないようにする
    this.mine = 0; // 自分が触った・置いたボール(光の輪がつく)の残り時間

    // 生まれた直後に重なっているボールとは、離れるまで衝突しない
    this.ignore = new Set();

    // プリンのプルプル(バネ)
    this.sq = 0;
    this.sqV = 0;
    this.sqAng = 0;
  }

  get rgb() {
    return THEMES[themeIndex].palette[this.type];
  }

  // 今のコードの中から、鳴らす音(Hz)を選ぶ
  pitch() {
    let notes = currentChord.notes;
    let idx =
      random() < 0.5 ? this.slot % notes.length : floor(random(notes.length));
    let n = notes[idx] + 12 * (this.sizeOct + TIMBRES[this.type].oct);
    let f = BASE_C * Math.pow(2, n / 12);
    while (f > 1800) f /= 2;
    return f;
  }

  // ぶつかった方向(angle)につぶれる
  squash(angle, amount) {
    this.sqAng = angle;
    this.sq = constrain(amount, 0, 0.4);
    this.sqV = 0;
  }

  startMoving() {
    let angle = random(TWO_PI);
    this.vx = cos(angle) * this.cruise;
    this.vy = sin(angle) * this.cruise;
    this.moving = true;
  }

  move() {
    if (this.chimeCool > 0) this.chimeCool--;
    if (this.mine > 0) this.mine--;

    // ぷるぷるのバネ運動(行き過ぎては戻る)
    this.sqV += -0.09 * this.sq;
    this.sqV *= 0.94;
    this.sq += this.sqV;

    // フワーっと消える処理
    if (this.fading) {
      this.alpha -= 3;
      this.x += this.vx;
      this.y += this.vy - 0.5; // ゆっくり浮かぶ
      this.vx *= 0.95;
      this.vy *= 0.95;
      this.size *= 1.005; // 少しふくらむ
      if (this.alpha <= 0) this.dead = true;
      return;
    }

    // 指でつかんでいる間は自動で動かさない
    if (this.grabbed) return;
    if (!this.moving) return;

    // 投げたときの速さは、ふだんの速さまでゆるやかに落ち着く
    let sp = sqrt(this.vx * this.vx + this.vy * this.vy);
    if (sp > this.cruise) {
      this.vx *= 0.985;
      this.vy *= 0.985;
    }

    this.x += this.vx;
    this.y += this.vy;

    let bounced = false;
    let wallAngle = 0;
    let hitX = this.x; // 音が鳴る場所(壁にぶつかった点)

    // 左右の壁
    if (this.x - this.size / 2 <= 0 || this.x + this.size / 2 >= width) {
      hitX = this.x < width / 2 ? 0 : width; // 左の壁なら左端、右の壁なら右端
      this.vx *= -1;
      this.x = constrain(this.x, this.size / 2, width - this.size / 2);
      bounced = true;
      wallAngle = 0;
    }

    // 上下の壁
    if (this.y - this.size / 2 <= 0 || this.y + this.size / 2 >= height) {
      this.vy *= -1;
      this.y = constrain(this.y, this.size / 2, height - this.size / 2);
      bounced = true;
      wallAngle = HALF_PI;
    }

    // 1回の衝突につき1回だけ処理
    if (bounced && this.bounceReady) {
      this.bounceReady = false;
      this.wallHits++;

      // 壁にぶつかってプルン
      this.squash(wallAngle, 0.12 + sp * 0.08);

      playSound(this, constrain(sp / 2.5, 0.3, 1), 0, hitX);
      ripples.push(new Ripple(this.x, this.y, this.rgb, this.size));

      // 自動で増えるのは AUTO_LIMIT まで(それ以上はプレイヤーが増やす)
      if (balls.length < AUTO_LIMIT) {
        let nb = spawnBall(this.x, this.y, this.type);
        nb.bounceReady = false;
      }

      // 2回当たったら消え始める
      if (this.wallHits >= MAX_WALL_HITS) {
        this.fading = true;
        this.vx *= 0.3;
        this.vy *= 0.3;
      }
    }

    // 壁から十分離れたら次の衝突を許可
    if (
      this.x > this.size / 2 + 5 &&
      this.x < width - this.size / 2 - 5 &&
      this.y > this.size / 2 + 5 &&
      this.y < height - this.size / 2 - 5
    ) {
      this.bounceReady = true;
    }
  }

  display() {
    let th = THEMES[themeIndex];
    let ctx = drawingContext;
    let a = this.alpha / 255;
    // つかんでいる間は少し大きくして「つかんでる」感を出す
    let s = this.size * (this.grabbed ? 1.1 : 1);
    let c = this.rgb;

    noStroke();

    if (th.glow) {
      // まわりにぼんやり光る
      ctx.save();
      let h = ctx.createRadialGradient(
        this.x,
        this.y,
        s * 0.3,
        this.x,
        this.y,
        s * 1.0
      );
      h.addColorStop(0, rgba(c, 0.3 * a));
      h.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = h;
      ctx.beginPath();
      ctx.arc(this.x, this.y, s * 1.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // 影
      fill(120, 100, 70, 25 * a);
      circle(this.x + 4, this.y + 5, s + 4);
    }

    // 自分が鳴らしたボールには、光の輪がつく(10秒ほどでだんだん消える)
    if (this.mine > 0 && !this.fading) {
      let k = min(1, this.mine / 120);
      noFill();
      stroke(255, 255, 255, 190 * k * a);
      strokeWeight(2);
      circle(this.x, this.y, s + 14 + 3 * sin(frameCount * 0.12));
      noStroke();
    }

    // 本体(プリンのように、ぶつかった方向につぶれたり伸びたりする)
    push();
    translate(this.x, this.y);
    rotate(this.sqAng);
    scale(1 - this.sq, 1 + this.sq * 0.7);

    ctx.save();
    let g = ctx.createRadialGradient(
      -s * 0.16,
      -s * 0.2,
      s * 0.03,
      0,
      0,
      s * 0.5
    );
    g.addColorStop(0, rgba(mixRGB(c, [255, 255, 255], 0.6), 0.95 * a));
    g.addColorStop(0.55, rgba(c, 0.92 * a));
    g.addColorStop(
      1,
      rgba(mixRGB(c, [0, 0, 0], th.glow ? 0.25 : 0.18), 0.95 * a)
    );
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, s / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    pop();

    // ハイライト
    fill(255, 255, 255, 100 * a);
    circle(this.x - s * 0.17, this.y - s * 0.17, s * 0.2);
  }
}

// ボールを生み出す(重なっている相手とは、離れるまで衝突しない)
function spawnBall(x, y, type) {
  let nb = new Ball(x, y, type);
  for (let o of balls) {
    if (dist(x, y, o.x, o.y) < (nb.size + o.size) / 2) {
      nb.ignore.add(o);
      o.ignore.add(nb);
    }
  }
  nb.startMoving();
  nb.squash(random(TWO_PI), 0.3); // ポンッと生まれてプルプル
  balls.push(nb);
  return nb;
}

// ボール同士がぶつかったら音が鳴って、はね返る
function handleCollisions() {
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      let a = balls[i];
      let b = balls[j];
      if (a.fading || b.fading) continue;

      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let d = sqrt(dx * dx + dy * dy);
      let minD = (a.size + b.size) / 2;
      let overlapping = d < minD;

      // 生まれた直後に重なっていた相手は、離れたら通常の衝突に戻す
      if (a.ignore.has(b) || b.ignore.has(a)) {
        if (!overlapping) {
          a.ignore.delete(b);
          b.ignore.delete(a);
        }
        continue;
      }

      if (!overlapping) continue;

      if (d === 0) {
        dx = 1;
        dy = 0;
        d = 1;
      }

      let nx = dx / d;
      let ny = dy / d;
      let overlap = minD - d;

      // めりこみを解消(つかんでいるボールは動かさない)
      if (a.grabbed) {
        b.x += nx * overlap;
        b.y += ny * overlap;
      } else if (b.grabbed) {
        a.x -= nx * overlap;
        a.y -= ny * overlap;
      } else {
        a.x -= (nx * overlap) / 2;
        a.y -= (ny * overlap) / 2;
        b.x += (nx * overlap) / 2;
        b.y += (ny * overlap) / 2;
      }
      for (let ball of [a, b]) {
        ball.x = constrain(ball.x, ball.size / 2, width - ball.size / 2);
        ball.y = constrain(ball.y, ball.size / 2, height - ball.size / 2);
      }

      let hit = false;
      let impact = 0.15;
      let strength = 0.5;

      if (a.grabbed || b.grabbed) {
        // 指でつついたボールは、やさしく押し出される
        let other = a.grabbed ? b : a;
        let dirx = a.grabbed ? nx : -nx;
        let diry = a.grabbed ? ny : -ny;
        other.vx = dirx * 2.5;
        other.vy = diry * 2.5;
        other.moving = true;
        hit = true;
        impact = 0.22;
        strength = 0.6;
      } else {
        // 近づいているときだけ、法線方向の速度を交換する
        let van = a.vx * nx + a.vy * ny;
        let vbn = b.vx * nx + b.vy * ny;
        if (van - vbn > 0) {
          impact = 0.12 + (van - vbn) * 0.08;
          strength = constrain((van - vbn) / 3, 0.3, 1);
          a.vx += (vbn - van) * nx;
          a.vy += (vbn - van) * ny;
          b.vx += (van - vbn) * nx;
          b.vy += (van - vbn) * ny;
          a.moving = abs(a.vx) + abs(a.vy) > 0.05;
          b.moving = abs(b.vx) + abs(b.vy) > 0.05;
          hit = true;
        }
      }

      if (hit) {
        // 両方ぶつかった方向にプルン
        let ang = atan2(dy, dx);
        a.squash(ang, impact);
        b.squash(ang, impact);

        // 鳴らす(連続で鳴りすぎないように)
        // 2つのボールの音が少しずれて鳴る → 小さなメロディーになる
        if (a.chimeCool <= 0 && b.chimeCool <= 0) {
          a.chimeCool = 20;
          b.chimeCool = 20;
          playSound(a, strength);
          playSound(b, strength * 0.8, 0.12);
          let mx = (a.x + b.x) / 2;
          let my = (a.y + b.y) / 2;
          ripples.push(new Ripple(mx, my, b.rgb, 40));
        }
      }
    }
  }
}

// ---- 指(マウス)操作 ----

// つかんだボールを指に追いかけさせる(速く動かしてもすり抜けない)
function updateHeld() {
  if (!held) return;

  let tx = constrain(mouseX, held.size / 2, width - held.size / 2);
  let ty = constrain(mouseY, held.size / 2, height - held.size / 2);
  let dx = tx - held.x;
  let dy = ty - held.y;
  let d = sqrt(dx * dx + dy * dy);

  let stepX = 0;
  let stepY = 0;
  if (d > 0.01) {
    let step = min(d, 24);
    stepX = (dx / d) * step;
    stepY = (dy / d) * step;
  }
  held.x += stepX;
  held.y += stepY;

  // 投げる勢い(1フレームあたりの動き)をなめらかに記録
  held.vx = lerp(held.vx, stepX, 0.4);
  held.vy = lerp(held.vy, stepY, 0.4);
}

function mousePressed() {
  enableSound();

  // リセットボタン
  if (overReset(mouseX, mouseY)) {
    resetGame();
    return false;
  }

  // 色(音色)えらび:選ぶと試し鳴らしする
  for (let i = 0; i < TIMBRES.length; i++) {
    let p = swatchPos(i);
    if (dist(mouseX, mouseY, p.x, p.y) < 24) {
      selectedType = i;
      let tmp = new Ball(p.x, p.y, i);
      tmp.mine = 1;
      playSound(tmp, 0.7);
      ripples.push(new Ripple(p.x, p.y, THEMES[themeIndex].palette[i], 30));
      return false;
    }
  }

  // ボールをつかむ
  for (let i = balls.length - 1; i >= 0; i--) {
    let ball = balls[i];
    if (ball.fading) continue;

    let d = dist(mouseX, mouseY, ball.x, ball.y);
    if (d < ball.size / 2 + 15) {
      held = ball;
      held.grabbed = true;
      held.vx = 0;
      held.vy = 0;
      held.squash(0, 0.18); // つかまれてプルン
      held.mine = 600;
      pressX = mouseX;
      pressY = mouseY;
      dragged = false;
      playSound(held, 0.5); // つかんだ瞬間に音が鳴る
      return false;
    }
  }

  // 何もないところをタップしたら、選んだ色のボールが生まれる
  if (balls.length < MAX_BALLS) {
    let nb = spawnBall(
      constrain(mouseX, 45, width - 45),
      constrain(mouseY, 45, height - 45),
      selectedType
    );
    nb.mine = 600;
    playSound(nb, 0.55);
    ripples.push(new Ripple(nb.x, nb.y, nb.rgb, nb.size));
  } else {
    // いっぱいのときは、波紋だけ出す
    ripples.push(new Ripple(mouseX, mouseY, THEMES[themeIndex].text, 30));
  }
  return false;
}

function mouseDragged() {
  if (!held) return false;
  if (dist(mouseX, mouseY, pressX, pressY) > 8) dragged = true;
  return false;
}

function mouseReleased() {
  if (!held) return false;

  let b = held;
  b.grabbed = false;
  b.mine = 600; // 離したあとも、ぶつかった音が自分の音だと分かる

  if (!dragged) {
    // タップだけなら、ゆっくりランダムに動き出す
    b.startMoving();
  } else {
    // ドラッグして離したら、その勢いで飛ばす
    let sp = sqrt(b.vx * b.vx + b.vy * b.vy);
    if (sp > 0.5) {
      // ゆるく離しても、ふだんの速さは保つ
      let target = constrain(sp, b.cruise, MAX_THROW_SPEED);
      b.vx = (b.vx / sp) * target;
      b.vy = (b.vy / sp) * target;
      b.moving = true;
    } else {
      b.vx = 0;
      b.vy = 0;
      b.moving = false;
    }
  }

  held = null;
  return false;
}

// ---- 音 ----

function enableSound() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  if (!masterGain) setupAudioChain();
  soundEnabled = true;
}

// たっぷりの反響:リバーブ(長い余韻)+ エコー(やまびこ)
function setupAudioChain() {
  let dest = audioCtx.destination;

  masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.6;

  // リバーブ
  reverbIn = audioCtx.createGain();
  let convolver = audioCtx.createConvolver();
  convolver.buffer = makeImpulse(7.0, 2.0);
  let wet = audioCtx.createGain();
  wet.gain.value = 0.75;
  reverbIn.connect(convolver);
  convolver.connect(wet);
  wet.connect(dest);

  // 原音
  let dry = audioCtx.createGain();
  dry.gain.value = 0.85; // 原音を強めにして、左右の位置がはっきり分かるようにする
  masterGain.connect(dry);
  dry.connect(dest);
  masterGain.connect(reverbIn);

  // エコー(だんだん丸く小さくなってくり返す)
  let echo = audioCtx.createDelay(2.0);
  echo.delayTime.value = 0.62;
  let echoTone = audioCtx.createBiquadFilter();
  echoTone.type = "lowpass";
  echoTone.frequency.value = 2800;
  let feedback = audioCtx.createGain();
  feedback.gain.value = 0.45;
  let echoOut = audioCtx.createGain();
  echoOut.gain.value = 0.4;

  masterGain.connect(echo);
  echo.connect(echoTone);
  echoTone.connect(feedback);
  feedback.connect(echo);
  echoTone.connect(echoOut);
  echoOut.connect(dest);
  echoOut.connect(reverbIn);

  // 背景のパッド(ゆったりしたコードの響き)用
  padGain = audioCtx.createGain();
  padGain.gain.value = 0.5;
  padGain.connect(dest);
  padGain.connect(reverbIn);

  // パッドの音量をゆっくり波打たせる
  let lfo = audioCtx.createOscillator();
  lfo.frequency.value = 0.08;
  let lfoDepth = audioCtx.createGain();
  lfoDepth.gain.value = 0.15;
  lfo.connect(lfoDepth);
  lfoDepth.connect(padGain.gain);
  lfo.start();
}

function makeImpulse(seconds, decay) {
  let rate = audioCtx.sampleRate;
  let length = Math.floor(rate * seconds);
  let buf = audioCtx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    let data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      let n = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      lp = lp * 0.6 + n * 0.4; // 少し丸めて、やわらかい響きにする
      data[i] = lp * 1.6;
    }
  }
  return buf;
}

// コードを時間でゆっくり切り替える
function updateChord() {
  if (!soundEnabled || !audioCtx || !padGain) return;
  if (millis() < nextChordAt) return;

  currentChord = CHORDS[chordIndex];
  chordIndex = (chordIndex + 1) % CHORDS.length;
  nextChordAt = millis() + CHORD_MS;

  playPad(currentChord);

  // コードが変わった合図に、そのコードの色の大きな波紋が画面中央からひろがる
  chordFlash = 1;
  ripples.push(
    new Ripple(width / 2, height / 2, currentChord.col, 0, 5, 1.1, 130)
  );
  ripples.push(
    new Ripple(width / 2, height / 2, currentChord.col, 0, 3.2, 1.1, 90)
  );
}

// ゆったりしたパッド(ふわっと現れて、次のコードと重なりながら消える)
function playPad(chord) {
  let now = audioCtx.currentTime;
  let len = CHORD_MS / 1000;
  // 前のコードは短く(1.6秒)で消え、新しいコードは0.8秒で立ち上がる
  // → 切りかわりの瞬間に、音もはっきり入れかわる
  let attack = 0.8;
  let release = 1.6;

  // 切りかわりの合図:新しいコードの音を、左から右へさっと鳴らす
  let sn = chord.notes.length;
  for (let i = 0; i < sn; i++) {
    let f = BASE_C * Math.pow(2, (chord.notes[i] + 12) / 12);
    let px = width * (0.15 + 0.7 * (i / (sn - 1)));
    playNote(f, 0, 0.55, i * 0.09, px);
  }

  let tones = [];
  for (let n of chord.notes) tones.push([n - 12, 0.025]); // 1オクターブ下で厚みを出す
  tones.push([chord.notes[0] - 24, 0.03]); // 低いルート音
  tones.push([chord.notes[chord.notes.length - 1], 0.012]); // 上のきらめき

  for (let [semi, amp] of tones) {
    for (let k = 0; k < 2; k++) {
      let osc = audioCtx.createOscillator();
      let gain = audioCtx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(BASE_C * Math.pow(2, semi / 12), now);
      osc.detune.setValueAtTime(k === 0 ? random(-6, -2) : random(2, 6), now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(amp, now + attack);
      gain.gain.setValueAtTime(amp, now + len);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + len + release);

      osc.connect(gain);
      gain.connect(padGain);

      osc.start(now);
      osc.stop(now + len + release + 0.1);
    }
  }
}

// 画面のx座標 → 左右の定位(-1 = 左いっぱい, 1 = 右いっぱい)
// 端に近いほどはっきり振れるようにしている
function panFromX(px) {
  let p = constrain((px / width) * 2 - 1, -1, 1);
  return Math.sign(p) * Math.pow(Math.abs(p), 0.75);
}

// ボールの音色で、今のコードの音を鳴らす
// strength: 強さ(0〜1) / delay: 鳴りはじめを遅らせる秒数
// px: 音が鳴った場所のx座標(省略するとボールの位置)
function playSound(ball, strength = 0.7, delay = 0, px = ball.x) {
  if (!soundEnabled || !audioCtx || !masterGain) return;

  chimes++;

  let f = ball.pitch();
  addNoteLabel(ball, f); // 鳴った音の名前を、ボールの上に出す
  playNote(f, ball.type, strength, delay, px);
}

// 音そのものを鳴らす(base: 周波数Hz / type: 音色の番号)
function playNote(base, type, strength = 0.7, delay = 0, px = width / 2) {
  if (!soundEnabled || !audioCtx || !masterGain) return;

  let tb = TIMBRES[type];
  let now = audioCtx.currentTime + delay;
  let vol = 0.35 + 0.65 * constrain(strength, 0, 1);

  // 鳴った場所に合わせて、音を左右に振る(右の壁なら右だけ、左の壁なら左だけ)
  let out = masterGain;
  if (audioCtx.createStereoPanner) {
    let panner = audioCtx.createStereoPanner();
    panner.pan.value = panFromX(px);
    panner.connect(masterGain);
    out = panner;
  }

  for (let [mult, amp] of tb.partials) {
    let f = base * mult;
    if (f > 9000) continue;

    // 各倍音を、ほんの少しずらした2本で鳴らす → ゆらぎ(うなり)が出る
    for (let k = 0; k < 2; k++) {
      let osc = audioCtx.createOscillator();
      let gain = audioCtx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(f, now);
      let cents = random(tb.spread * 0.4, tb.spread);
      osc.detune.setValueAtTime(k === 0 ? -cents : cents, now);

      // 高い倍音ほど早く消える
      let dur = tb.dur / (1 + (mult - 1) * 0.35);
      let peak = 0.07 * amp * vol * tb.gain;

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + tb.attack);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + max(dur, tb.attack + 0.2)
      );

      osc.connect(gain);
      gain.connect(out);

      osc.start(now);
      osc.stop(now + max(dur, tb.attack + 0.2) + 0.05);
    }
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}
