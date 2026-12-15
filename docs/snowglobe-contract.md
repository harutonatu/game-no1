# ひよこの スノードーム（本物の 3D。フォルダ名 snowglobe）— 部品どうしの約束（契約書）

作成 2026-12-15（PM）。状態：**約束（第 1 版・数値は案）**。計画書 [docs/plans/snowglobe.md](plans/snowglobe.md) の §3（物理とカメラ）・§4（部品と約束）・§5（軽量化）・§6（対象端末と動かない環境）を写した（W-09）。担当（A ロジック・B 描画・M 部品の形・I 入力・C 画面とつなぎ・D vendor/効果音/メニュー/配信・E テスト）が同じ約束のもとで**並列に**作るための 1 枚紙です。章の番号は計画書と同じにしてある（§3〜§6）。

**数値はすべて「案」です。試作（段 1。12/18 の公開）で触って直し、直したらこの文書も同じコミットで更新します（W-09）。** 約束に写すのは直した後の値です。計画書とこの文書が食い違ったら、直した方（この文書）を正とし、計画書は追って合わせます。

## 0. ユーザーの言葉と決定（そのまま引用）

- 「クリスマスですね。スノードームの中をふわふわと飛び回るスマホゲームを作りたいです。今のゆびあそびの仕組みで動かすことは可能か？」
- 「眺めて楽しむ、というのがいいですね。箱庭チックなのがいいです。傾きを検出するのではなくコントローラー的なのを用意してほしい」
- 選択：飛ぶのは「ひよこ」（ゆびあそびの ひよこ）・期限は「クリスマス（12/25）まで」
- 「ひよこの後ろの少し上からの目線で見えるようにしたい」
- 「疑似３Dってどんな感じだろう。本物の３ｄがいいかな。アイフォーン１５以降で快適に動作する、という条件としましょう」
- 「描画処理を軽くするための取り組みは、段階的にしてください。まずは１～３までの取り組みにしましょう」（1〜3 と 4〜6 の中身は §5）
- 実装の承認：「おすすめで」（2026-12-15。実装を始める）

**決めてあること**（ユーザー）：目的なし・勝ち負けなし・点数なし（眺めて楽しむ箱庭）。ひよこ。操作は画面上のコントローラー（**傾きセンサーは使わない**。`DeviceMotion` を読まない）。本物の 3D・ひよこの後ろの少し上からの目線。**iPhone 15 以降で快適**が条件。描画の軽量化は段階的に・最初は 1〜3。広告・課金・急かす仕掛け（時間制限・ログインボーナス・通知）なし。クリスマス（12/25）まで。

**PM の仮決め**（ユーザーはまだ答えていない。変えられる）：名前は「ひよこの スノードーム」／メニューのカードに Best の行を出さない（`noBest`）／12/18 に「しさくちゅう」の札つきでメニューに出し（v96）、12/23 に札を外す（v97）／絵は外部サービスを使わずコードだけ（3D の部品＝球・円錐・箱などの組み立て。外部の 3D モデル・画像は使わない）／「ドームをタップした所へ飛ぶ」案は外す。

## 1. 遊びの核

眺めて楽しむ箱庭。ひよこがスノードームの中を ふわふわ とぶ。家・街灯に近づくと灯りがともり、もみの木の星にさわると鈴が鳴り、雪だるまは ぼうしを持ち上げ、ドームを ゆらす と雪が舞う。目的・点数・勝ち負けはない。失敗が無い。ゲームの中身は保存しない（毎回まっさら）。

## 2. 方式：three.js を固定版で入れる

- 版：**three 0.185.1**（MIT）。置き場所：`games/snowglobe/vendor/three.module.min.js`・`games/snowglobe/vendor/three.core.min.js`・`games/snowglobe/vendor/LICENSE`。npm の `three@0.185.1` の `build/` と `LICENSE` をそのまま写す（**書き換えない**。`@license` の行を消さない）。リポジトリに `package.json`・`node_modules` は入れない。
- 読み方：**相対 import**（`import * as THREE from './vendor/three.module.min.js'`）。importmap は使わない。WebGL2 が前提。
- ひよこ・家・木・街灯・雪だるまは外部のモデルを使わず、球・円錐・円柱・箱・押し出し（星）を組み立てる（ローポリのおもちゃ風。頂点の色で塗る＝テクスチャ無し）。

## 3. 物理とカメラ（logic.js。DOM・three.js・時計に触れない純ロジック）

### 3.1 固定の刻みと決定性

- `STEP = 1/120` 秒。`step(state, input, dt)` は `dt` を `[0, 0.1]` に切って `state.acc` にためて、`STEP` ごとに回す（**決定的**。dt の分け方で結果が変わらない）。`dt` が数でない・負・無限なら 0。
- 乱数は logic.js の中の種つき乱数（mulberry32。`state.rng`）だけ。`Math.random` は使わない。
- 速さの更新は指数の減衰で厳密に：`v ← v·e^(−K·STEP) + a·(1 − e^(−K·STEP))/K`、`p ← p + v·STEP`。
- **毎刻み new しない**（配列・物を作らない。雪は `Float32Array` を書きかえる）。

### 3.2 操作：スティックは「上下＝前進・後退、左右＝方向転換」（決定）

- 後ろから追うカメラとの相性が良いので、ひよこの向き＝カメラの向きで、**画面の上＝いつも前**（画面基準にすると、横に倒すと円をえがいて回ってしまう）。
- 前進のときの左右は「曲がりながら進む」。止まったまま左右だけなら その場で向きを変える（見回し）。
- 左右に回るとき、ひよこの体を回る側へ少し傾ける（見た目だけ。render。状態は `chick.tiltT`）。

### 3.3 数値の案（**試作で直す。直したら約束を更新**）

| 名前 | 値（案） | 意味 |
|---|---|---|
| `A_FWD` | 2.4 u/s² | 前進の力（いっぱい）。終速 2.4÷1.5＝**1.6 u/s**（ドームの端から端まで 約 5 秒） |
| `BACK` | 0.5 | 後退は前進の半分の力 |
| `TURN_MAX` | 2.0 rad/s | いっぱいに倒したときの回る速さ（約 115 度/秒。1 周 3.1 秒） |
| `TURN_TAU` | 0.12 s | 回る速さが目当てに近づく時間（ぴくっ と回らない） |
| `K` | 1.5 /s | 空気の抵抗（3 方向とも）。手を離すと 0.46 秒で速さが半分（ゆっくりの慣性） |
| `B_NET` | −0.3 u/s² | 重さ − 浮く力。何もしないと終速 **0.2 u/s** で ゆっくり沈む |
| `HOVER` | 0.16·sin(2π·t/1.6) | ふわふわ上下する ゆらぎ（飛んでいる間だけ） |
| `FLAP_V` | +1.0 u/s | ふわっ 1 回で上向きの速さに足す |
| `FLAP_COOL` | 0.25 s | ふわっ の間の最短（押しっぱなしの くり返しは 0.35 秒ごと。input.js 側） |
| `VMAX` | 2.6 u/s | 速さの上限（切る） |
| `R_CHICK` | 0.16 u | ひよこの当たりの半径 |
| `R_IN` | 3.95 u | ガラスの内側。中心からの距離が `R_IN − R_CHICK` をこえたら球の上へ戻し、外向きの速さを −0.3 倍（はね返り） |
| `GROUND(x,z)` | −1.6 ＋ 0.08·cos(0.9x)·cos(0.9z) | 雪の地面。下回ったら戻し `vy = 0`、横の速さを e^(−6·STEP) 倍（すべる）。止まると `landed` |
| 物の当たり | 家・木・雪だるま・街灯は**縦の円柱**（`SCENE` の r と高さ h） | 中に入ったら外へ押し戻す（はね返り 0）。屋根・木の上には すわれる（上の面で `landed`） |
| スティックの曲がり | 出力 ＝ 向き × ((\|d\|−0.12)/(1−0.12))^1.5 | 0.12 未満は 0（遊び）。長さは 1 をこえない |
| `LIGHT_HOLD` | 10 s | 灯りがついている長さ（離れても。消えるのに 1.5 秒） |
| `SHAKE_COOL` | 1.0 s | ゆらす の間の最短 |

座標（単位 u）：ドームの中心が (0, 0, 0)、ガラスの内側の半径 `R_DOME = 4.0`。y が上。雪の地面は y ≈ −1.6、ひよこが上がれるのは足もとの y ≈ +2.5 まで（`CEIL_Y`＝2.5。`CEIL_SOFT`＝2.0 から上は上向きの速さが弱まり、2.5 で止まる。ガラスの天井にはくっつかない）。向き `yaw`（ラジアン）：前＝(sin yaw, 0, cos yaw)。始めは ひよこ (0, ground(0,1.2) ≈ −1.562, 1.2)（地面にすわった状態）・yaw＝π（村の真ん中のもみの木の方を向く）。大きさの目安：ひよこ 高さ 0.32・家 0.8〜1.0・もみの木 1.8・雪だるま 0.7・街灯 1.0。

### 3.4 雪（logic.js が動かす。render は配列をそのまま GPU へ渡す）

- 粒の数：既定 `N_SNOW = 2000`・動きを減らす設定（`calm`）で 800・**上限 3000**（`create` が切る。デバッグの `snow(n)` も 3000 で切る）。
- `snow.pos`＝`Float32Array(3N)`（x,y,z の並び。render の `BufferAttribute` にそのまま使う＝写さない）・`snow.vel`＝`Float32Array(3N)`・`snow.rest`＝`Float32Array(N)`（止まっている残りの秒）。
- 落ちる速さ 0.12〜0.30 u/s（粒ごと）＋横の ゆれ 0.05·sin(t·w＋φ)、`K_SNOW = 1.2`。地面に着いたら止まり、3〜6 秒あとにドームの上の方（y > 1.5 の球の中）へ戻して降り直す。ガラスの内側で止める。
- **ふわっ**：ひよこから 0.8 以内の粒に外向き `1.2·(1 − d/0.8)` u/s。**ゆらす**：全部の粒に上向き 1.0〜2.0・横 ±0.8 u/s（乱数）、ひよこに横 ±0.4。`SHAKE_COOL = 1.0 s`。

### 3.5 景色の置き場所 `SCENE`（logic.js。近さの判定と当たりに使う。描き方は models.js）

案（試作で直す）：家 3 軒 (−1.8, 0.6)・(1.7, 0.9)・(−0.5, 2.3)、もみの木 (0, −1.2)（星は y ≈ 0.3）、雪だるま (1.0, −0.2)、街灯 2 本 (−0.9, −0.4)・(0.6, 1.9)。
形：`{ id, kind: 'house'|'lamp'|'tree'|'snowman', x, z, r, h, reach }`（凍らせる）。`reach` に入ると `lights[i].t = LIGHT_HOLD`、同じ物の音は 3 秒に 1 回まで（`cool`）。

### 3.6 カメラ（logic.js の `camera()`。Node でテストできる純ロジック）

- 目当て：ひよこの**後ろ `CAM_D = 2.2` u・俯角 `CAM_PITCH = 17°`**（後ろへ 2.10・上へ 0.64）。見る点＝ひよこ＋(0, 0.12, 0)。
- **高く飛ぶほど見下ろす**（2026-12-15 試作で調整。空だけが写らないように）：俯角は 地面からの高さ h が `CAM_H0 = 0.25` u までは 17°、`CAM_H1 = 1.6` u で `CAM_PITCH_HI = 52°`、間は smoothstep（すわっているときは 17° のまま）。
- 画面の中の ひよこ（render）：レンズを上へずらして、ひよこ（見る点）を縦長で画面の上から 67%（`LOOK_SHIFT = 0.34`、横長はその 0.6 倍）に置く。高さ 0.8〜2.0 u では、画面のいちばん下が 72° 下向きまで写るように ずらしを減らす（下限 −0.35。0.3 秒で なめらかに）。ガラスのそばで高く、カメラが上へ回れないときも 地面や家が画面の下に入る。
- **遅れて追う（スプリング）**：カメラの向き（yaw）は ひよこの yaw へ時定数 `CAM_TAU_YAW = 0.35 s`、位置は `CAM_TAU_POS = 0.20 s` で近づく（指数で厳密に。固定の刻みで回す）。
- **ガラスの外へ出ない**：カメラが中心から `R_CAM = 3.7` をこえる所なら、見る点からカメラへの線の上を見る点の方へ縮めて内側に入れる（最短 0.7 u）。線の上では 0.7 u より近くなる所（天井・ガラスのそば）では、目当ての所を中心の方へまっすぐ半径 `R_CAM` へ戻す（見る点から 0.7〜2.7 u のとき。だめなら向きを中心の方へ曲げて 0.7 u）。
- **地面にめり込まない**：カメラの y を `GROUND(x,z) + 0.3` 以上にする（同じく線の上で上げる）。
- 家・木に隠れても気にしない（最初の版。後回し）。
- ゆらす：カメラに 0.4 秒の小さなゆれ（振れ幅 0.04 u。`calm` では無し）。
- 出す物：`{ x, y, z, tx, ty, tz }`（位置と見る点）。render は `camera.position.set` と `lookAt` だけ。

## 4. 部品と約束

### 4.1 ファイルと担当

| ファイル | 中身 | 触ってよい担当 |
|---|---|---|
| `games/snowglobe/index.html` | DOM・CSS。`<title>` の直後で `../../common/debug.js`。そのあと `common/sfx.js`・`logic.js`・`input.js`・`main.js`（ふつうの script）、最後に `render.js`（`type="module"`）。`version.js`・`notice.js` は読まない（保存の見張りが要らない） | C |
| `games/snowglobe/logic.js` | `window.SnowLogic`（物理・雪・カメラ・反応・`SCENE`・保存の検証）。DOM・three.js・時計に触れない。ふつうの script＋末尾で `module.exports`（Node のテストが `require`） | A |
| `games/snowglobe/models.js` | ES module。three.js で部品の形を作る。頂点の色で塗る。形を 1 つにまとめる `merge()` | M |
| `games/snowglobe/render.js` | ES module。`window.SnowRender` を置いて `document` に `snowrender` の知らせを出す。レンダラー・光・ガラス・雪の粒・灯り・丸い影・カメラ・描く数の数え | B |
| `games/snowglobe/input.js` | `window.SnowInput`（スティック・ボタン・キーボード） | I |
| `games/snowglobe/main.js` | ループ（rAF・隠れたら止める）・つなぎ・WebGL が使えないときの案内・効果音・あそびかた・デバッグの命令・テスト用の窓口 | C |
| `games/snowglobe/vendor/` | three.js 0.185.1 の 2 ファイル＋`LICENSE`（書き換えない） | D |

D はほかに `index.html`（ルート。`GAMES`・`noBest`・ART だけ）・`sw.js` の `APP_FILES`・`common/sfx.js`（snowglobe の分だけ）。E はテスト（§7・§8）。版上げは F（`common/version.js`・`sw.js` の `CACHE_VERSION`）。

### 4.2 SnowLogic（A）

```js
SnowLogic.create(seed, { calm }) → state
SnowLogic.step(state, input, dt) → events[]   // input = { sx, sy, flap, shake }（sx：右が +＝右へ回る、sy：上が +＝前進。flap・shake は「押された」1 回だけ true）
SnowLogic.camera(state) → { x, y, z, tx, ty, tz }   // 状態の中の cam（step が固定の刻みで動かす）から読む
SnowLogic.SCENE / SnowLogic.CONST                    // 凍らせる
SnowLogic.curve(dx, dy) → { sx, sy }                  // スティックの曲がり（input.js も使う）
SnowLogic.ground(x, z) → y
SnowLogic.loadHelp(raw) → bool                        // "1" だけ true
SnowLogic.setSnowCount(state, n) → n                // 雪の数を 0〜3000 に切って変える（雪の配列を作り直す。render は pos の入れ替わりで付け直す）
```

state（数はどれも有限。`step` のあとも必ず有限）：

```js
{ v: 1, t, acc, rng,
  chick: { x, y, z, yaw, yawRate, vx, vy, vz, flapT, landed, sitT, tiltT },
  cam: { x, y, z, yaw, shakeT },
  snow: { n, pos, vel, rest },          // Float32Array(3n)・Float32Array(3n)・Float32Array(n)
  lights: [{ id, t, cool }],            // SCENE と同じ順
  hit: { x, y, z, t },                  // ガラスに当たった所（光の輪）
  shakeT, flapCool, calm }
```

events：`flap`・`bump {speed}`（速さ 0.5 以上だけ）・`land`・`light {id, kind, k}`（k＝0〜4 の音の高さ。五音音階の 1 音）・`suzu`・`snowman`・`shake`。

反応の表（どれも責めない・急かさない）：

| きっかけ | 反応 | 音 |
|---|---|---|
| ふわっ | ひよこが上へ浮く・はね 2 枚が上下（0.25 秒）・まわりの雪が外へ舞う | `flap` |
| 家に近づく | 窓に灯り（黄色・0.3 秒で明るく）＋家の前の光の輪。離れても 10 秒ついて 1.5 秒で消える | `light(k)` |
| 街灯に近づく | 電球がともり、足もとに光の輪 | `light(k)` |
| もみの木の星にさわる | 星が光り、飾りが下から順に光る | `suzu` |
| 雪だるまに近づく | ぼうしを ちょっと持ち上げる（0.6 秒） | `snowman` |
| ガラスに当たる | はね返る（強さ 0.3）。当たった所に小さな光の輪（うすく・広がりは 0.16 rad まで。2026-12-15 試作で調整：大きく白いと ひよこのまわりの輪っかに見えた） | `bump`（速いときだけ） |
| 雪の地面に降りる | 雪が ぽふっ と舞う・ひよこが すわる | `land` |
| ゆらす | カメラが 0.4 秒 ゆれ、雪がいっせいに舞い上がり 8〜12 秒で ふわふわ 落ちる | `shake` |

何もしなくても雪は降り続け、ひよこは沈んで すわる（首をかしげる動きは作らない。2026-12-15 決定。体の傾きは回るときの `chick.tiltT` だけ）。

### 4.3 SnowRender（B）・models（M）

```js
// render.js（type=module）
const r = SnowRender.create(canvas, { calm });   // 作れないときは throw（main が案内を出す）
r.resize(cssW, cssH)                             // ピクセル比は端末のまま（第 1 段階。§5）
r.frame(state, events, dt)                       // 毎コマ：ひよこ・カメラ・雪（needsUpdate）・灯りの色・ガラスの uniform → render
r.stats() → { calls, triangles, points, transparent, lights, shadow, dpr, drawMs }  // テストとデバッグ用（renderer.info から）
r.dispose()
// models.js（M。three.js の BufferGeometry を返す。position・normal・color の 3 つ・index なし）
chick() → { body, wingL, wingR }  house(i) → geometry  tree() → { body, ornaments:[{x,y,z}], star:{x,y,z} }
lamp() → { body, bulb:{x,y,z} }  snowman() → { body, hat }  ground() → geometry  sky() → Float32Array（星の位置）
merge(list) → geometry                           // 頂点の色ごと 1 つにまとめる
```

**ひよこの部品の表**（足もと＝原点、前＝+z。色はあまいものあつめの ひよこ：Y #F2D13A・O #F28C28・P #F29BC2・K #2B2B33）：

| 部品 | 形 | 大きさ・置き場所 | 色 |
|---|---|---|---|
| 体 | 球 16×12 | 半径 0.15、(0, 0.15, 0)、y 0.95 倍 | Y |
| 頭 | 球 16×12 | 半径 0.11、(0, 0.30, 0.05) | Y |
| 頭の毛 | 円錐 6 面 ×3 | 半径 0.02・高さ 0.06、頭のてっぺんに少しずつ傾けて | Y |
| くちばし | 円錐 6 面 | 半径 0.03・高さ 0.06、(0, 0.29, 0.16) 前向き | O |
| 目 | 球 8×6 ×2 | 半径 0.018、(±0.05, 0.33, 0.14) | K |
| ほっぺ | 球 8×6 ×2（平たく） | 半径 0.025、(±0.08, 0.28, 0.11) | P |
| はね | 球 10×8 を平たく ×2（**別の形**。付け根で回す） | 半径 0.09、(±0.14, 0.17, −0.01) | Y の少し濃い色 |
| 足 | 箱 ×2 | 0.04×0.02×0.06、(±0.05, 0.01, 0.03) | O |
| しっぽ | 円錐 6 面 | 半径 0.04・高さ 0.07、(0, 0.18, −0.15) 後ろ上向き | Y |

家（箱の壁・三角柱の屋根〔赤・青・緑〕・えんとつ・ドア・屋根に雪）、もみの木（円錐 3 段・幹・星は押し出し 5 角）、街灯（細い円柱・電球の球）、雪だるま（球 2〜3・炭の目・にんじんの鼻・ぼうし＝円柱 2 つ・マフラー＝つぶした輪）。どれも面の少ない形（球 8〜12 分割・円錐 6〜8 分割）。

### 4.4 SnowInput（I）

```js
const detach = SnowInput.attach({ zone, base, knob, flapBtn, shakeBtn }, {
  onStick(sx, sy),   // 曲げたあとの値（SnowLogic.curve）
  onFlap(), onShake(), onHelp()
});
SnowInput.state() → { sx, sy, holding, pointers }   // テスト用
```

| 部品 | 大きさ・置き場所 | ふるまい |
|---|---|---|
| **スティック** `#stickZone` > `#stickBase` > `#stickKnob` | 台の直径 **120px**（高さ 360 以下の窓は 104px）、つまみ 52px、当たりは台のまわり 160×160px。**左下**（下・左から 16px＋安全域） | アナログ。上下＝前進・後退、左右＝方向転換（§3.2）。つまみは中心から最大 44px。**指を離す・pointercancel・画面が隠れる・窓の外に出たら 0.12 秒で中心へ戻る**（出力も 0）。当たりの中ならどこを押してもつまみは指の位置へ（台は動かさない） |
| **ふわっ** `#flapBtn` | 直径 **76px** の丸。**右下** | 押した瞬間に 1 回。押しっぱなしなら 0.35 秒ごと |
| **ゆらす** `#shakeBtn` | 直径 56px の丸。ふわっ の上（間 12px） | 押すと 1 回。1 秒は効かない（見た目は うすく・音なし） |

- **マルチタッチ**：Pointer Events で `pointerId` ごとに持ち主を決める。`setPointerCapture`。スティックを倒したまま ふわっ を押せる。
- **キーボード**：↑↓・W S＝前進・後退、←→・A D＝方向転換（0.15 秒で 0→1 に なめらかに）、スペース＝ふわっ（押しっぱなしでくり返し）、X＝ゆらす、？＝あそびかた。
- ダブルタップ拡大の抑止・長押しの選択とメニューの抑止（`touch-action: none`・`user-select: none`・`-webkit-touch-callout: none`・`dblclick`・`gesturestart`・`contextmenu` を止める。ほかのゲームと同じ形）。
- 最初の版は両手が基本。片手向け「かんたん そうさ」・左右の入れかえは後回し。あそびかたに「キーボードでも あそべるよ」を書く。
- ボタンは 56〜76px・字は 14px 以上・失敗が無い・音は小さめ。ボタンは絵と字の両方。

### 4.5 DOM（C）

- `#topBar`：`#backBtn`（`<a href="../../">← メニュー</a>`・44px 以上）・`h1`「ひよこの スノードーム」・`[data-cmd="help"]`（？）・`#soundBtn`（aria-label「こうかおん」）。
- `#stage` > `canvas#dome`（画面いっぱい・`touch-action: none`）・`#pad`（§4.4）。
- `#helpOverlay.overlay` > `.card[role=dialog]` > `h2`・`dl.howto`・`[data-cmd="help-ok"]`「はじめる」（はじめての時だけ出す・？で いつでも開く。開いている間は物理を止める）。
- **`#noGlCard`**（WebGL が使えないとき。§6.2）：`role=dialog`・「この きかいでは うごかないみたい。iPhone 15 いじょうで あそんでね」・［メニューへ もどる］（44px 以上）。
- 配置：縦はコントローラーを下の帯に重ねる。横（高さ ≤ 500）はスティックを左下・ボタンを右下（canvas は全面のまま）。安全域（`env(safe-area-inset-*)`）を足す。iPhone 15・15 Plus／Pro Max の縦・横で収まる（テスト GW6）。

### 4.6 保存・効果音・デバッグ・窓口

- **保存**：ゲームの中身は**保存しない**（毎回まっさら）。保存キーは `snowglobe.help`（"1" だけ有効。壊れた値・読めないときは「見ていない」扱い）の 1 つだけ。保存の見張り（X-20・X-24）は要らない。
- **効果音**：`YubiSfx.create("snowglobe")`：`flap` `light(k)` `suzu` `snowman` `bump` `land` `shake`（＋共通の `start` `toggle`）。vol 0.03〜0.07。`GAP_SNOW = { flap: 0.15, light: 0.25, bump: 0.4, land: 0.4, suzu: 0.8, snowman: 0.8, shake: 1 }`。
- **デバッグ**（`?debug=1`。`YubiDebug.command`。テストも使う）：`stats`（§5.4 の表示）・`bench`（§5.4 のけいそく）・`dpr(n)`・`snow(n)`（**測るためだけ**。既定は変えない）・`goto(x, y, z)`・`lightall`・`shake`・`seed(n)`・`advance(sec)`（ループを待たずに物理を進めて 1 回描く。テスト用）。
- **テスト用の窓口**：`window.__snow = { state(), input(), stats(), logic, glOk }`（読むだけ）。

### 4.7 メニュー（D）

`GAMES` の最後に `{ name: "ひよこの スノードーム", desc: "ひよこが スノードームの なかを ふわふわ。ゆきを まわせて、まどに あかりを ともそう（iPhone 15 いじょう）", url: "games/snowglobe/", noBest: true, art: "snowglobe", tag: "しさくちゅう" }`（tag は 12/23 に外す）。

- **`noBest: true` のときは Best の行を出さず、aria-label にもベストを入れない**（index.html の組み立て 2 か所だけ）。
- 絵 `snowglobe`：メニューの ART に小さなドームと ひよこと雪を足す（コードだけ）。
- `sw.js` の `APP_FILES` に 9 つ（§6.3）。

## 5. 描画の軽量化の段階（ユーザー決定 2026-12-15「描画処理を軽くするための取り組みは、段階的にしてください。まずは１～３までの取り組みにしましょう」）

### 5.1 第 1 段階（最初の版 v96・v97 に入れる）：① 描く数を減らす ② まとめて描く ③ 1 画素あたりの計算を軽くする

**① 描く数を減らす**
- **視錐台カリング**（`frustumCulled = true` の既定）。動かない景色は**四方の 4 つの区画に分けてまとめる**（後ろの区画は描かない）。
- **距離で省く**：カメラの `far = 12`。ドームの外は夜空の色（`scene.background`）と遠い星の点だけ。
- **LOD の代わりに最初から面の少ない形**（球 8〜12 分割・円錐 6〜8 分割。ひよこだけ 16 分割）。
- **雪の粒の上限**：既定 2000・`calm` 800・**上限 3000**。

**② まとめて描く**
- **インスタンシング**：窓・電球・木の飾り・木の星は **1 つの `InstancedMesh`**（色だけ `instanceColor`）。
- **動かない景色の形の結合**：家・木・街灯・雪だるまの体・地面を頂点の色つきで `merge()`（区画ごとに 1 つ＝4 つ）。動く部品（ひよこの はね 2 枚・雪だるまの ぼうし）だけ別。
- **材質は 6 つまで**：景色・ひよこ＝`MeshLambertMaterial({ vertexColors, flatShading })` 共用／光る物＝`MeshBasicMaterial` 共用／丸い影と光の輪＝`MeshBasicMaterial({ vertexColors })`／雪と星＝`PointsMaterial`／ガラス＝`ShaderMaterial` 1 つ。テクスチャは雪の粒の丸 1 枚（コードで描く 32×32）だけ。
- **雪は 1 回で描く**：`Points`。位置は logic の `Float32Array` をそのまま使い `needsUpdate` だけ。
- **描く回数の目安**（テスト GW12）：**1 コマ 16 回以下**（見込み 約 11 回）。三角形 **2 万以下**。

**③ 1 画素あたりの計算を軽くする**
- **影は使わない**（`renderer.shadowMap.enabled = false`）。ひよこと物の足もとに**丸い影の絵**（不透明。半透明を増やさない）。
- **光は 2 個**：`HemisphereLight` ＋ `DirectionalLight` 1 つ。**点光源（`PointLight`）は使わない**。灯りは光る物の色（`MeshBasicMaterial`）と、地面の上の**光の輪の絵**（頂点の色を書きかえる）で見せる。
- **半透明はガラス 1 枚だけ**：`BackSide` の球 1 枚（32×24 分割）・`depthWrite: false`・最後に描く。ふちほど白く光る＋固定の光の筋 2 本＋当たった所の光の輪を**同じシェーダーの中で**描く。雪と星は `alphaTest`（切り抜き）で不透明として描く。
- **後処理は使わない**。`antialias: false`。霧（fog）も使わない。材質は Lambert（Standard・Physical は使わない）。

**最初から入れる共通の約束**：物理の固定刻み（§3.1）・**裏で止める**（`visibilitychange` で rAF を止め、戻ったら dt を 0 から。あそびかた・WebGL の案内を開いている間も物理を止める）・毎コマ new しない書き方（three.js の `Vector3` などは作り置き）。

### 5.2 第 2 段階（最初の版には入れない。実機で測って必要なときだけ）

| 区分 | 中身 | 順番 |
|---|---|---|
| ④ ピクセル比・解像度・フレームレート | ピクセル比の上限（3 → 2）・動的な解像度・フレームレートの上限（30fps 等） | 1 番目：ピクセル比の上限 2 → 2 番目：動的な解像度 |
| ⑤ オブジェクトのプール | 雪の舞い上がり・光の輪などを作り置きで回す仕組み | 3 番目 |
| ⑥ 圧縮テクスチャ | KTX2 など | 4 番目（要らない見込み） |

進む条件（iPhone 15 以降の実機で、どれか 1 つ）：①［けいそく］60 秒の平均が 55fps を下回る ②1 秒ごとの fps が 45 を下回る秒が 3 回以上 ③10 分遊ぶと本体が熱くなる・画面が暗くなるとユーザーが感じる ④試作（12/18）の実機でユーザーが「カクカクする」「重い」と言う。進むときは PM が計画書に書き、ユーザーに 1 行で知らせてから入れる（④ の 1 番目から 1 つずつ。1 つ入れるたびに測り直す）。

### 5.4 測り方

- **`?debug=1` の表示**（`stats`）：fps（1 秒ごと・60 秒の平均・いちばん低い 1 秒）・1 コマの時間の中央と 95%・`renderer.info` の描く回数と三角形・ピクセル比・雪の数・物理の 1 回の時間。
- **［けいそく］**（`bench`）：60 秒の決まった飛び方（ぐるっと 2 周・5 秒ごとに ゆらす・雪 2000）を自動で流し、最後に 1 行（`平均 59.8fps・最低 57・45未満 0秒・描く 11回・三角 9800・dpr 3`）を出す。
- **クラウドの Playwright は性能の目安に使わない**（ソフトウェアで描くため）。テストは**決まった数の上限**（描く回数・三角形・半透明の数・光の数・影なし・雪の上限。GW12）と、Node の物理の時間（GL10）で見る。

## 6. 対象端末と、動かない環境の扱い

### 6.1 対象

- **条件：iPhone 15 以降で快適**（60fps を目安。§5.2 の条件で確かめる）。メニューのカードの説明に「（iPhone 15 いじょう）」と書く。**画面の大きさも iPhone 15 以降を条件とする**（ユーザー決定 2026-12-15「画面のサイズもiPhone15以降でお願いします」）：確認・テストの必須サイズは iPhone 15（393×852・横 852×393）と iPhone 15 Plus／Pro Max（430×932・横 932×430）。iPad 縦横は参考（崩れない）。SE 縦横（320×568）は必須から外し、動作の保証をしない（落ちない・メニューへ戻れるは今までどおり）。
- iPhone 15 より前の機種でも WebGL2 があれば動く（重いかもしれない。機種は Web から正しく分からないので**止めない**。PM の仮決め：計画書 §11 の質問 1 のおすすめ①）。

### 6.2 WebGL が使えないとき（落ちない・メニューへ戻れる）

main.js（ふつうの script）が最初に `document.createElement('canvas').getContext('webgl2')` を試す。次のどれかなら `#noGlCard` を出し、［メニューへ もどる］で戻れる（コンソールエラーを出さない）：
1. `webgl2` が作れない（`null`・例外）。
2. `render.js`（module）が 8 秒たっても `snowrender` を知らせない。
3. `SnowRender.create` が例外を投げる。
4. 遊んでいる途中に `webglcontextlost` → 1 回だけ作り直しを待ち（`webglcontextrestored`）、5 秒もどらなければ案内を出す。
   - 5 秒は **見えているときだけ**数える（隠れている間に失ったら、戻ったとき数え始める）。
   - 案内を出したあとでも、`webglcontextrestored` が来たら（理由がコンテキストの案内なら）案内を閉じてループを続ける。
   - 2 の「8 秒」で出した案内も、あとで `render.js` が `ok: true` で来たら閉じて始める。1・3 の案内は閉じない。

### 6.3 オフライン

`sw.js` の `APP_FILES` に 9 つ足す：`./games/snowglobe/`・`index.html`・`logic.js`・`input.js`・`main.js`・`render.js`・`models.js`・`vendor/three.module.min.js`・`vendor/three.core.min.js`（`vendor/LICENSE` は足さない）。置き場が 約 760KB 増える。

### 6.4 テストの環境（事実。2026-12-15 に試した）

クラウドの Chromium（画面なし）・WebKit（画面なし・画面あり）とも WebGL2 が作れ、第 1 段階の作りで動く（約 56〜57fps・ソフトウェア描画）。**画面のテストは WebGL のまま組める**。WebKit は今までどおり `HEADED=1`。性能は iPhone の目安にならない（§5.4）。画面のテストはフレームを待たず `advance(sec)` で決定的に確かめる。

## 7. 触るファイル

| ファイル | 担当 |
|---|---|
| `games/snowglobe/index.html` `main.js` | C |
| `games/snowglobe/logic.js` | A |
| `games/snowglobe/models.js` | M |
| `games/snowglobe/render.js` | B |
| `games/snowglobe/input.js` | I |
| `games/snowglobe/vendor/`（3 ファイル）・ルート `index.html`（GAMES・noBest・ART）・`sw.js` の `APP_FILES`・`common/sfx.js` の `SNOWGLOBE` の表・`GAP_SNOW`・`create` の振り分け・先頭のコメントの一覧 | D |
| `common/version.js`・`sw.js` の `CACHE_VERSION` | F（12/18 v96 札つき・12/23 v97 札を外す。公開までに master が進んでいたら次の番号） |
| `tests/cases/snowglobe-logic.mjs`（GL）・`tests/cases/snowglobe-ui.mjs`（GW）・`tests/run.mjs`（2 行）・`tests/mutants/mutate.mjs`（MG）・`tests/cases/sound.mjs`（A7 の WANT と音名の表）・`tests/README.md`・`tests/design.md` | E |
| `docs/snowglobe-contract.md`・`CLAUDE.md`（本数 15・一覧に `snowglobe`）・`docs/handoff.md` | PM |

メニューの枚数・DG1・ボタンの 44px・V11・V13・V14 は `GAMES` から読むので、自動で snowglobe も見る。

## 8. テストの番号（頭は GL・GW・MG。中身は計画書 §8）

- **GL（Node で logic.js を `require`）**：GL1 決定的・GL2 ふわふわ沈む・GL3 慣性と前進・GL4 旋回・GL5 ふわっ・GL6 境界（種 200 通り×60 秒）・GL7 カメラ・GL8 数値が暴れない・GL9 雪・GL10 重さ（`step(1/60)` の中央 0.5ms 以内・雪 2000）・GL11 反応・GL12 スティックの曲がり・保存の検証。
- **GW（画面。smoke は GW1〜GW3、ほかは full）**：GW1 開く・GW2 スティック・GW3 ふわっ／ゆらす／キーボード／効果音・GW4 マルチタッチ（Chromium だけ）・GW5 カメラ・GW6 画面に収まる（必須は iPhone 15（393×852・横 852×393）と iPhone 15 Plus／Pro Max（430×932・横 932×430）。iPad 縦横は参考（崩れない）。SE 縦横（320×568）は必須にしない）・GW7 メニューへ戻る／Best の行が無い・GW8 壊れた保存・GW9 隠れたら止まる・GW10 動きを減らす設定・GW11 オフライン・GW12 描画の上限（描く回数 ≤ 16・三角形 ≤ 2 万・半透明 1・光 2・影なし・雪 ≤ 3000）・GW13 WebGL が使えない・GW14 コンテキストを失う。WebKit の smoke は GW1〜GW3（CDP を使わない形）。
- **MG（変異。snowglobe の分だけ流す）**：ロジック MG1 空気の抵抗を外す（GL3）・MG2 ガラスの内側に戻さない（GL6）・MG3 地面で止めない（GL2・GL6）・MG4 ふわっ の間を 0（GL5）・MG5 dt を切らない（GL8）・MG6 速さの上限を外す（GL6）・MG7 `Math.random` に変える（GL1）・MG8 ふわっ で雪を押さない（GL9）・MG9 灯りが消えない（GL11）・MG10 音の 3 秒を 0（GL11）・MG11 遊び 0.12 を 0（GL12）・MG12 `loadHelp` が何でも true（GL12）・MG13 カメラをガラスの内側に入れない（GL7）・MG14 カメラを地面の上に上げない（GL7）・MG15 旋回の向きを逆に（GL4）・MG16 雪の上限を外す（GL9）。画面 MG17 指を離してもつまみが戻らない（GW2）・MG18 pointercancel で戻らない（GW4）・MG19 隠れてもループが止まらない（GW9）・MG20 影を本物にする（`shadowMap.enabled = true`。GW12）・MG21 WebGL が無いときの案内を出さない（GW13）。置換元が今のコードに 1 回だけあることを確かめる。
