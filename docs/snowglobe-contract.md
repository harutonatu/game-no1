# ペンギンの スノードーム「おおきな ほし」（本物の 3D。フォルダ名 snowglobe）— 部品どうしの約束（契約書）第 3 版

作成 2026-12-16（PM・Opus）。状態：**約束（第 3 版・数値は案）**。第 2 版（v97「ちいさな ほし」・ひよこ）を、計画書 [docs/plans/snowglobe-bigplanet.md](plans/snowglobe-bigplanet.md)（おおきな ほし・飛行視点・ペンギン）の決まった内容で書き直した（W-09）。前の土台の計画書は [snowglobe-planet.md](plans/snowglobe-planet.md)（第 2 版）・[snowglobe.md](plans/snowglobe.md)（第 1 版）。

担当（A ロジック・B 描画・M 部品の形・C 画面とつなぎ・D 効果音とメニュー・E テスト・F 版上げと git）が、**この 1 枚だけ読んで並列に作れる**ように、関数名・引数・戻り値・state と events の形・DOM の id・公開 API・効果音・保存キー・定数を表にしてある。

- **数値はすべて「案」**。試作（12/17 の v98）で触って直し、直したらこの文書も同じコミットで直す（W-09）。
- **計画書とこの文書が食い違ったら、この文書が正**。食い違いをこの文書で決めた所には「**決定**」と書き、§10 に一覧にした（第 3 版の決定は #33 から。第 2 版の #1〜#32 も §10.2 に残す）。
- どの担当も、**この約束とちがう・迷う所があれば、直さずに止まって報告する**。
- 「表面の距離」の単位は u（星の半径 6 の世界の長さ）。**配置の数は第 3 版から全部 u で持ち、使う所で ÷R_P して角（rad）にする**（第 2 版は rad で持っていた）。

---

## 0. ユーザーの言葉と決定（そのまま引用。担当への指示にもこのまま引用する）

### 0.1 第 1 版（v96）までの言葉

- 「クリスマスですね。スノードームの中をふわふわと飛び回るスマホゲームを作りたいです。今のゆびあそびの仕組みで動かすことは可能か？」
- 「眺めて楽しむ、というのがいいですね。箱庭チックなのがいいです。傾きを検出するのではなくコントローラー的なのを用意してほしい」
- 「疑似３Dってどんな感じだろう。本物の３ｄがいいかな。アイフォーン１５以降で快適に動作する、という条件としましょう」
- 「描画処理を軽くするための取り組みは、段階的にしてください。まずは１～３までの取り組みにしましょう」
- 「画面のサイズもiPhone15以降でお願いします」

### 0.2 第 2 版（v97「ちいさな ほし」）の言葉

- 「ひよこの操作はあんまりしたくないんだよね。丸いスノードームって言っても台があるとかじゃなくって、ほんと地球なんだよね。地球を、ちっちゃな星をスノードーム、そこをなんかこうひよこがパタパタパタとふわふわと飛んでいる感じで、地面には街があるわけ。教会とかお家とか人も歩いててほしいな、街灯もあったりとかして、でそこを上下にこうゆらゆら揺れて飛んでいる、そんな感じがいいんだよ。」
- 操作の度合い：「ときどき行き先を指す」・「あと、揺らすは残して」・時間は「ずっと夜」。

### 0.3 第 3 版（v98・v99「おおきな ほし」）の言葉

- v97 を実機で見て：「いいねー…でも…地球はもっと大きい方がいい。球体のスノードームだとギリ分かるくらいの大きさ…3倍くらいの直径…かな」
- カメラ：「飛行視点（おすすめ）」（主役の後ろの少し上から街の近くを飛ぶ。星の地平線が丸く見え、ガラスの球は画面のふちにうっすら。星の裏側へ行くとカメラも回り込む）
- 主役：「ひよこは、ペンギンに変えてください。ペンギンが海を泳ぐように飛ばして」
- 計画書の問いと日程への答え：「おすすめで進めて」＝ **ペンギンは空を泳ぐ**（海は作らない）・**村 6 つ＋林と雪原**・**12/17 を v98（試作・札「しさくちゅう」）・12/23 を v99（仕上げ・札を外す）**。
- 参考の絵：ユーザーの画面録画（雪の山あいの街の上を赤い飛行機が屋根すれすれに低く飛ぶ。空にオーロラと三日月、遠くに雪山の地平線、手前に もみの木と灯りの家）。

### 0.4 決めてあること

**v97 から引き継ぐ（変えない）**：眺めて楽しむ箱庭・点数なし・勝ち負けなし／自動で飛ぶ＋タップで行き先（`wander`・`go`・`circle`）／［ゆらす］（X）・Enter＝つぎへ・ドラッグなし／ずっと夜／three.js 0.185.1（vendor はそのまま）／傾きセンサーを使わない／iPhone 15 以降・必須サイズ 4 つ／保存は `snowglobe.help` だけ／WebGL なしの案内（§6.2）／軽量化は第 1 段階（影なし・光 2・半透明 1）／テストの上限（描く回数 16・三角形 2 万）／フォルダ名・保存キー・`YubiSfx.create("snowglobe")`・`window.__snow`／メニューに Best の行を出さない（`noBest`）／絵はコードだけ／**コードの中の名前 `state.chick`・`CHICK_SCALE`・`CHICK_H`・`chick.ph` は据え置き**（chick＝主役のペンギン。コメントにそう書く）。

**v97 から変わる**：星の半径 2 → 6・ガラス 4 → 10・カメラ（星まるごと → 飛行視点）・主役（ひよこ → ペンギン、羽ばたき → 泳ぎ）・町（星いっぱいの 34 個 → 村 6 つ＋林）・雪（星ぜんたいの殻 → カメラのまわり）・空（色 1 つ → 空の球：オーロラ・三日月・雪山）・ガラス（外から見る → 中から見る）・動かない景色（1 つ → 12 区画）・名前「ペンギンの スノードーム」・音 `flap` → `swim`。

**PM で決めたこと（ユーザーに聞いていない。試作で変えられる）**：ゲーム名「ペンギンの スノードーム」／ペンギンの大きさ 1.3 倍／速さ 1.4 倍／月はいつも左上の空／オーロラ・三日月・雪山は 3 つとも入れる／ガラスは空のふちの うすい光／版の番号は 12/17 を v98・12/23 を v99。

### 0.5 v97 → v98 で変わる所・消える所（まとめ）

| ファイル | 消える | 変わる | 増える |
|---|---|---|---|
| `logic.js` | `bobAt`・CONST の `SNOW_R_OUT` `SNOW_RESPAWN` `N_FIB` `STREET_CLEAR` `PLAZA_CLEAR` `LAMP_OFF` `STREET_W` `PLAZA_RAD` `POND_RAD` `P_SIDE` `POI_FALL` `CAM_DIST` `CAM_BETA` `LOOK_K` `BOB_A1` `BOB_T1` `BOB_A2` `BOB_T2` `WING_HZ` `WING_HZ_CALM`・`cam.d`・`cam.beta`・フィボナッチ球の候補 | `CONST`（§3.4）・`buildWorld`（村 6＋林。§3.6）・`stepFly`（泳ぎ・ひれ・滑空・pitch）・`create`／`repair`／`resetChick`／`placeChick`（新しい項目）・`stepCam`（`cam.alt`・circle の間の U）・`camera`（飛行視点。§3.10）・`makeSnow`／`respawn`／`stepSnow`（カメラのまわり。§3.5）・`pickPoi`（u の重み）・`stepPeople`／`personPos`（u・18 人）・`state.v` 2 → 3 | `swimAt`・`WORLD.villages`・SCENE の `vil`・chick の `sw` `swA` `swT` `pitch` `glideT` `glideNext`・cam の `alt` `back` `up` `pitch`・CONST の `SWIM_*` `STROKE_*` `GLIDE_*` `PITCH_*` `CAM_BACK` `CAM_UP` `CAM_PITCH` `CAM_TAU_ALT` `SNOW_LOCAL` と u の配置の数 |
| `render.js` | `PORT_FILL`・`LAND_FILL`・`BOTTOM_FIT`・`bottomTan`・ひよこ（`chick` の体＋`wingL`・`wingR` の Mesh 3 つ）・`scene.background` の色・ガラスの「画面に固定の光の筋」 | `R_GLASS` 4→10・`NEAR` 0.1→0.05・`FAR` 35→45・`fitFov`（§4.3）・`PORT_SHIFT` 0.12→0.20・`pickModels`（`M.penguin`）・地面の uniform（u ÷ R_P）・`glowGeo`（20 面 → 8 面）・`buildMovers`／`updateMovers`（人 18・ぼうし 4・鐘・ひれ 2）・`updateSnow`／`matSnow`（0.03・ふちで小さく）・`matStar`（地平線の下を捨てる）・ガラス（BackSide・世界に固定の光の弧）・`updateCamera`（空の球の uniform・月 1.9）・`stats()` | 空の球（`SKY_VS`・`SKY_FS`）・12 区画（`chunkOf`・`updateChunks`）・ペンギン（体の Mesh 1＋ひれは動く小物）・`setScale(k)`・`LAND_SHIFT` |
| `models.js` | `chick()` | `planet(o)`（分割 10 → 16）・`house(i)`（屋根の雪の板）・`snowman()`（分割 8×6） | `penguin()` |
| `input.js` | — | **変えない** | — |
| `main.js`・`index.html` | `__snow.project()` の `center` `left` `right` `bottom`・デバッグ `cam` の `d` `beta` | 題名・h1・説明・aria-label・あそびかた（ペンギン）・`handleEvents` の `go` → `swim`・`goto` の説明 | デバッグ `cam({ back, up, pitch })`・`scale({ k })`・`__snow.project()` の `horizon` |
| `common/sfx.js` | `flap` | `GAP_SNOW`・先頭のコメント | `swim` |
| ルート `index.html` | ART のひよこ | snowglobe の `name`・`desc`・ART | — |
| `sw.js` | — | `CACHE_VERSION` だけ（**ファイルは増えないので `APP_FILES` は変えない**） | — |

---

## 1. 遊びの核と絵

眺めて楽しむ箱庭。**おおきな ほし**（雪の球・半径 6）の上に村が 6 つあり、間は もみの木の林と雪原。ペンギンが**自動で**、屋根の少し上の空を**水の中を泳ぐように**飛ぶ（ひれを ゆっくり大きく かく・体が うねる・ときどき すーっと すべる）。カメラはペンギンの後ろの少し上から追う（飛行視点）。近づくと窓・街灯・教会に灯りがともり、鐘・鈴が鳴り、雪だるまが ぼうしを上げる。人が道を歩き、村から村へも歩いていく。地面をタップすると、ペンギンはそこへ泳いでいく。［ゆらす］でスノードームぜんたいが ゆれて雪が舞い、ペンギンが くるっと 1 回転する。目的・点数・勝ち負けはない。**ずっと夜**。

縦の画面（iPhone 15。**§3.10.5 の式で計算した既定の構図**。**決定** #36）：

```
┌──────────────────────┐
│ ← メニュー  ペンギンの スノードーム ？ ♪ │
│ ╲ ～～ オーロラ（緑の帯）～～    🌙  ╱ │ ← 空：オーロラ・三日月・夜空の星（ガラスの うすい光が ふち と 弧）
│        🐧 ←ペンギン（泳ぐ）            │ ← ペンギンは上から 30〜40%（地平線より少し上＝雪山と空の前）
│ ▲▲  ▲▲▲ 雪山の稜線  ▲▲ ▲▲▲     │
│  ⌒⌒⌒⌒ 丸い地平線（星のふち）⌒⌒⌒  │ ← 地平線は上から 40〜47%
│   🏠 ⛪   🌲🌲   🏠  💡           │
│ 🌲  🏠💡  人 人   💡🏠  🌲        │ ← ペンギンの真下の村（上から 60〜75%）
│  🏠    道（ふみかためた雪）   🏠      │ ← 手前の家・街灯・人が大きい
│ 🌲🌲     ❄  ❄   ❄           [ゆらす] │
└──────────────────────┘
```

- 星（雪の球・半径 `R_P = 6`）の上を、ペンギンが屋根の少し上（高さ 0.45〜1.3）を泳ぐように飛ぶ。カメラはペンギンの後ろ 2.4・上 1.4 から 40° 見下ろす。
- **地平線は丸い**。地平線の上に雪山のシルエット・オーロラ・三日月・星。
- **星が小さい（R 6）ので、カメラから見た地平線は水平より約 43° 下**。計画書の案の数（後ろ 2.4・上 1.4）では、**ペンギンは地平線より 5〜13° 上**（空と雪山を背にする）に見え、真下の村は地平線より下に大きく見える（計画書 §1.1 の「ペンギンは地平線のすぐ下」は、この星の大きさとペンギンの大きさでは同時に満たせない。§3.10.5・**決定** #36）。
- ガラスの球（半径 `R_GLASS = 10`）は中から見る：空のふちほど うすく白く・世界に固定の光の弧 2 本が空をゆっくり横切る。
- 星の裏側へ行くとカメラも回り込む（カメラはいつも星の中心まわりの向き U・F で追うので、裏も表もない）。
- **操作しなくても飽きない**目当て：2 分で 4 か所以上に寄り道・直前 4 か所は選ばない・近い村の物を選びやすく、ときどき遠い村へ（林と雪原を越える）・着くと 3〜5 秒くるっと回る・教会は選ばれやすい（重み 2 倍）・いつも 0.3 u/s 以上で泳ぐ・うねり・ひれのリズム・ときどき滑空。

## 2. 方式：three.js を固定版で入れる（v96 のまま）

- 版：**three 0.185.1**（MIT）。`games/snowglobe/vendor/three.module.min.js`・`three.core.min.js`・`LICENSE`。**書き換えない**。`package.json`・`node_modules` は入れない。
- 読み方：相対 import（`import * as THREE from './vendor/three.module.min.js'`）。importmap は使わない。WebGL2 が前提。
- 形は外部のモデルを使わず、球・円錐・円柱・箱を組み立てる（頂点の色で塗る＝テクスチャ無し）。空・オーロラ・月・山・ガラスはシェーダーで描く（画像を使わない）。

---

## 3. ロジック（logic.js。DOM・three.js・時計に触れない純ロジック。担当 A）

### 3.1 固定の刻みと決定性（v97 のまま）

- `STEP = 1/120` 秒。`step(state, input, dt)` は `dt` を `[0, 0.1]` に切って `state.acc` にため、`STEP` ごとに回す（**決定的**。dt の分け方で結果が変わらない）。`dt` が数でない・負・無限なら 0。
- 乱数は種つき乱数（mulberry32。`state.rng`）だけ。`Math.random` は使わない。
- 時間で近づく量は**指数で厳密に**：`x ← xT + (x − xT)·e^(−STEP/τ)`。
- **毎刻み new しない**（作り置きを書きかえる。カメラの位置の作り置きも）。`step` が返す events の配列と出来事の物だけは作ってよい。

### 3.2 座標・主役（ペンギン）の持ち方・符号（v97 のまま）

- 座標（単位 u）：**星の中心が原点**。y が上。右手系（three.js と同じ）。
- **表面の距離** `sd(a, b) = R_P · acos(clamp(â·b̂, −1, 1))`（高さは見ない）。
- 主役の向きと場所を**クォータニオン** `chick.q`（`Float64Array(4)`＝`[x, y, z, w]`）で持つ。基準の形は **上＝+Y・前＝+Z・左＝+X（右＝−X）**。
  - 上 `u = rotate(q, +Y)`・前 `f = rotate(q, +Z)`。足もとの世界の位置 `(x, y, z) = (R_P + alt)·u`。
  - **前へ進む**：`ds = speed·STEP`、`q ← q ⊗ axisAngle(+X, ds/ρ)`。ρ は **`mode === 'go'` のときだけ `R_P`**、ほかは `R_P + alt`（第 2 版 決定 #24 のまま）。
  - **向きを変える**：`q ← q ⊗ axisAngle(+Y, yawRate·STEP)`。**`yawRate > 0` は左へ回る**。
  - 毎刻みの終わりに `q` を正規化。毎刻み `chick.x,y,z`・`ux,uy,uz`・`fx,fy,fz` を書き出す。
- 体の傾き `chick.tiltT = clamp(−yawRate / TURN_MAX, −1, 1)`（正＝右へ傾く。見た目だけ）。

### 3.3 飛び方（`stepFly`）

#### 3.3.1 3 つの状態（`state.mode`。v97 のまま）

| mode | 何をする | 終わり |
|---|---|---|
| `'wander'` | 寄り道の目当て（`goal`＝SCENE の灯りのある物 1 つ）へ `V_CRUISE` で向かう。向きに ゆるい さまよい を足す | 着く（表面の距離 < `ARRIVE`）→ `'circle'`（`goal.t` ＝ `CIRCLE_T_POI` の間の乱数） |
| `'go'` | タップした点へ `V_GO` で向かう（さまよい なし・**滑空しない**） | 着く → `'circle'`（`goal.t = CIRCLE_T_TAP`） |
| `'circle'` | 目当ての点のまわりを表面の半径 `CIRCLE_R` で**左回り**に回る（`V_CIRCLE`） | `goal.t ≤ 0` → `'wander'`（`pickPoi`） |

- **かじ取り**・**circle の接線と半径の補正**・**速さ**（`V_TAU`・目当ての手前 `SLOW_D` で落とす）：式は v97（第 2 版 §3.3.1）のまま。数だけ §3.4。**回れる半径 V_CIRCLE ÷ TURN_MAX ＝ 0.423 ≦ ARRIVE 0.45** を数で保証（GL4 ⑨）。
- **滑空中は速さの目当て `vT` に ×`GLIDE_V`**（§3.3.3）。
- **寄り道の選び方**（`pickPoi`）：灯りのある物から `recent`（直前 `POI_RECENT = 4` 個）を除き、重み `w = exp(−sd(主役の足もと, 物) / POI_FALL_U)`（**表面の距離 u**）、教会は ×`CHURCH_W`。種つき乱数で 1 つ。
- **タップ**・**吸い付き**（物の `r + TAP_SNAP` の中でいちばん近い物）・**つぎへ**（`input.next`）：v97 のまま。
- **はじめ**（`create`）：主役は**教会の上空**（u＝教会の n・前 f＝大きな もみの木の方への接線）、`altBase = ALT_CRUISE`・`alt` は §3.3.2 の式・`speed = V_CRUISE`。`mode = 'wander'`・`goal` ＝ 大きな もみの木・`recent = [木, 教会, −1, −1]`。

#### 3.3.2 高さ（v97 の式の `bob` を `swim` に置きかえるだけ）

```
lift   = max_k (h_k + ALT_CLEAR) · ramp(d_k; r_k, r_k + ALT_NEAR)
altT   = clamp(max(ALT_CRUISE, lift), ALT_MIN, ALT_MAX)
altBase → altT へ ALT_TAU で近づく
swim   = chick.swA · sin(chick.sw)                                       // 泳ぎのうねり（§3.3.3）
hop    = hopT > 0 ? HOP_A · sin(π · (1 − hopT / HOP_T)) : 0
floor  = max(ALT_MIN, max_k (h_k + ALT_FLOOR) · ramp(d_k; r_k + 0.10, r_k + 0.40))
alt    = clamp(altBase + swim + hop, floor, ALT_MAX)
```

- d_k は主役の足もとの向きと物 k の**表面の距離（u）**。`ramp` は v97 のまま。
- 頭のてっぺん ＝ `R_P + alt + CHICK_H·CHICK_SCALE` ≦ 6 + 1.30 + 0.286 ＝ 7.59 ≦ `R_GLASS − 0.15` ＝ 9.85（いつも満たす。GL6）。

#### 3.3.3 泳ぎ（ペンギン。毎刻み・`stepFly` の中。計画書 §4.2）

```
// ① 滑空（wander・circle の間だけ）
if mode === 'go':      glideT = 0                      // go の間は滑空しない・glideNext も減らさない
else if glideT > 0:    glideT −= STEP; if glideT ≤ 0 → glideT = 0, glideNext = rand(GLIDE_EVERY)
else:                  glideNext −= STEP; if glideNext ≤ 0 → glideT = rand(GLIDE_T)
gliding = glideT > 0

// ② うねりの振幅と周期（mode で目当てが変わる。位相は続ける）
(aT, tT) = mode === 'go' ? (SWIM_A_GO, SWIM_T_GO) : mode === 'circle' ? (SWIM_A_CIRCLE, SWIM_T_CIRCLE) : (SWIM_A_WANDER, SWIM_T_WANDER)
if gliding: aT ×= GLIDE_SWIM
swA → aT・swT → tT へ SWIM_TAU で近づける
sw += 2π / swT · STEP（[0, 2π) に折り返す）

// ③ ひれ（chick.ph＝かきの位相）
hz = clamp(STROKE_BASE + STROKE_K · speed, STROKE_MIN, STROKE_MAX) · (calm ? STROKE_CALM : 1)
if !gliding: ph += 2π · hz · STEP（[0, 2π) に折り返す）        // 滑空中は止める。ゆらす で 2 倍にはしない

// ④ 体の上下の向き（高さを決めたあと）
pitchT = atan2(alt − altPrev, max(speed, 0.3) · STEP)          // altPrev はこの刻みのはじめの alt
pitch  → pitchT へ PITCH_TAU で近づけ、±PITCH_MAX で切る        // 正＝頭が上（上るとき正）
```

- 速さの目当て：`vT ×= GLIDE_V`（滑空中）。滑空中の速さ 0.75·0.85 ＝ 0.64（circle 0.47）でも 0.3 以上（GL2 ②）。
- `rand([a, b])` ＝ `a + (b − a)·rnd(state)`。
- ひれのリズム：wander 0.75 u/s → 1.08 回/秒・go 1.25 → 1.53 回/秒・circle 0.55 → 0.90 回/秒（go は wander の 1.4 倍。GL14 ① の 1.2 倍以上）。
- `chick.ph` は v97 の「はねの位相」から「**ひれの位相**」に意味が変わる（名前は据え置き）。

### 3.4 数値（`SnowLogic.CONST`。凍らせる。**案**。**全部の表**。v97 から変わった物は太字）

| 名前 | 値（案） | 意味 |
|---|---|---|
| `STEP`・`DT_MAX` | 1/120・0.1 | v97 のまま |
| `R_P` | **6.0** | 星（雪の地面）の半径（ユーザー「3倍くらいの直径」） |
| `R_GLASS` | **10.0** | ガラスの球（見た目）。カメラのいちばん外（8.8）より 1 u 以上外 |
| `CHICK_SCALE`・`CHICK_H` | **1.3**・**0.22** | ペンギンの形の倍率（render）・元の高さ（頭のてっぺん＝足もと＋0.22×1.3） |
| `ALT_CRUISE` | 0.80 | ふつうの高さ |
| `ALT_MIN`・`ALT_MAX` | 0.45・1.30 | 高さの下限・上限 |
| `ALT_CLEAR`・`ALT_NEAR` | 0.35・0.6 | 物の高さ＋これを目当てに／物のふちから この表面の距離で上がり始める |
| `ALT_FLOOR` | 0.20 | 物の上では必ず h＋これ より上 |
| `ALT_TAU` | 0.6 s | 高さが目当てへ近づく時間 |
| **`SWIM_A_WANDER`・`SWIM_T_WANDER`** | **0.12 u・2.4 s** | うねり（wander） |
| **`SWIM_A_GO`・`SWIM_T_GO`** | **0.07 u・1.6 s** | うねり（go。急いでまっすぐ） |
| **`SWIM_A_CIRCLE`・`SWIM_T_CIRCLE`** | **0.09 u・3.0 s** | うねり（circle。ゆったり） |
| **`SWIM_TAU`** | **0.5 s** | 振幅と周期が目当てへ近づく時間（mode が変わる・滑空の出入り。**決定** #43） |
| **`STROKE_BASE`・`STROKE_K`** | **0.4 /s・0.9 /u** | ひれのリズム ＝ BASE ＋ K×速さ |
| **`STROKE_MIN`・`STROKE_MAX`・`STROKE_CALM`** | **0.6・1.6 /s・0.7** | リズムの下限・上限・calm の倍率 |
| **`GLIDE_EVERY`** | **[6, 11] s** | 滑空の間（種つき乱数） |
| **`GLIDE_T`** | **[1.5, 2.5] s** | 1 回の滑空の長さ |
| **`GLIDE_V`・`GLIDE_SWIM`** | **0.85・0.3** | 滑空中の速さの倍率・うねりの倍率 |
| **`PITCH_MAX`・`PITCH_TAU`** | **0.35 rad・0.15 s** | 体の上下の向きの上限・なめらかさ（**決定** #42） |
| `V_CRUISE`・`V_GO`・`V_CIRCLE` | **0.75・1.25・0.55** u/s | 速さ（v97 の 1.4 倍） |
| `V_TAU`・`SLOW_D` | 0.6 s・**1.0** | 速さの変わり方・手前で落とし始める表面の距離 |
| `TURN_MAX`・`TURN_TAU`・`K_STEER` | 1.3 rad/s・0.35 s・2.5 | 回る速さ |
| `WANDER_A` | 0.22 rad/s | さまよいの強さ |
| `CIRC_K` | 2.0 /u | circle の半径のずれの補正 |
| `ARRIVE`・`CIRCLE_R` | **0.45・0.60** | 着いた・回る半径（表面の距離） |
| `CIRCLE_T_TAP`・`CIRCLE_T_POI` | 6 s・[3, 5] s | 回る長さ |
| `POI_RECENT`・`CHURCH_W` | 4・2 | 寄り道の選び方 |
| **`POI_FALL_U`** | **3.0 u** | 寄り道の重みの落ち方（表面の距離。v97 の `POI_FALL 0.9 rad` の代わり） |
| `TAP_SNAP` | 0.15 | タップの吸い付き（物の r ＋これ） |
| `LIGHT_HOLD`・`LIGHT_FADE`・`SOUND_COOL` | 30 s・1.5 s・3 s | 灯り |
| `SHAKE_COOL` | 0.95 s | ゆらす の間の最短 |
| `SHAKE_SNOW_UP`・`SHAKE_SNOW_SIDE` | [1.0, 2.0]・0.8 | ゆらす：雪を外向きに・横に |
| `HOP_A`・`HOP_T` | 0.25・0.6 s | ゆらす：跳ねる高さ・長さ（くるっと 1 回転も この長さ。render） |
| `P_STOP` | 1.0 s | ゆらす：人が立ち止まる |
| `WOB_A`・`WOB_HZ`・`WOB_T` | 0.05 rad・2.2 /s・0.9 s | ゆらす：スノードームぜんたいの ゆれ |
| **`CAM_BACK`・`CAM_UP`・`CAM_PITCH`** | **2.4 u・1.4 u・40°（rad で持つ）** | 飛行視点（§3.10） |
| `CAM_TAU_UP`・`CAM_TAU_FWD`・**`CAM_TAU_ALT`** | **0.5・1.2・1.0** s | カメラの遅れ（`CAM_TAU_FWD` は GL7 ④ のため 1.0 → **1.2**。**決定** #50・#54） |
| `CAM_SHAKE_T`・`CAM_SHAKE_A` | 0.4 s・**0.06** | ゆらす：カメラのゆれ |
| `N_SNOW`・`N_SNOW_CALM`・`N_SNOW_MAX` | 1400・560・3000 | 上限 3000 は v97 のまま。既定・calm は決定 #64 |
| `SNOW_FALL`・`SNOW_SWAY`・`K_SNOW`・`SNOW_REST` | [0.12, 0.30]・0.05・1.2・[3, 6] | v97 のまま |
| **`SNOW_LOCAL`** | **5.5 u** | 雪を置く、カメラのまわりの球の半径（§3.5） |
| **`N_VIL`・`HOUSES_PER_VIL`・`MAX_HOUSES`** | **6・8・48** | 村の数・村ごとの家・家の上限 |
| **`HOUSE_S_U`** | **[1.2, 2.2] u** | 家の候補：広場の中心から道にそって |
| **`LAMP_S_U`・`LAMP_OFF_U`** | **0.90・0.28 u** | 街灯：広場の中心から道にそって・道から横へ |
| **`VIL_FIRS`** | **3** | 村の中の小さな もみの木の上限 |
| **`FOREST_N`・`FOREST_RAD_U`** | **10・[1.5, 3.5] u** | 林：雪原（三角）ごとの候補の数・中心からの半径 |
| **`POND_S_U`** | **2.0 u** | 池：村 −y の広場から斜め（腕と腕の間）へ |
| **`STREET_CLEAR_U`**・`ROAD_GAP`・**`PLAZA_KEEP_U`**・`ITEM_GAP` | **0.52**・0.20・**0.75**・0.05 u | 置ける条件（§3.6） |
| **`STREET_W_U`・`PLAZA_RAD_U`・`POND_RAD_U`** | **0.16・0.55・0.8 u** | 道の帯の幅（±）・広場の半径・池の半径（render は ÷R_P して rad で渡す） |
| `N_PEOPLE`・**`PEOPLE_PER_VIL`** | **18・3** | 歩く人 |
| `P_SPEED`・**`P_SIDE_U`**・**`P_START_U`**・`P_STEP_HZ`・`P_BOB` | [0.10, 0.16] u/s・**0.10 u**・**1.5 u**・1.8 歩/s・0.012 | 歩く人（§3.7） |
| `HELP_KEY` | `'snowglobe.help'` | 保存キー |

**消す（v97 の CONST）**：`SNOW_R_OUT` `SNOW_RESPAWN` `N_FIB` `STREET_CLEAR` `PLAZA_CLEAR` `LAMP_OFF` `STREET_W` `PLAZA_RAD` `POND_RAD` `P_SIDE` `POI_FALL` `CAM_DIST` `CAM_BETA` `LOOK_K` `BOB_A1` `BOB_T1` `BOB_A2` `BOB_T2` `WING_HZ` `WING_HZ_CALM`。

**変異の置換元にする行**（A は 1 回だけ現れるこの形で書く。E と合わせる）：`STROKE_K: 0.9,`・`GLIDE_EVERY: Object.freeze([6, 11]),`・`ARRIVE: 0.45,`・`ALT_CLEAR: 0.35,`・`ROAD_GAP: 0.20,`・`SOUND_COOL: 3,`・`SHAKE_COOL: 0.95,`（§8.3）。

### 3.5 雪（カメラのまわりだけに降らせる。計画書 §5）

- 数・配列・上限は v97 のまま：`snow = { n, pos: Float32Array(3n), vel: Float32Array(3n), rest: Float32Array(n) }`。既定 1400・`calm` 560・上限 3000。render は `pos` をそのまま GPU へ渡す。
- **カメラの位置 `camP`**：§3.10 の式で、**ゆれを入れない**位置（**決定** #46）。`stepCam` のあと毎刻み 1 回出して作り置きに入れる（`create` でも出す）。
- **置ける所** ＝ `|p − camP| ≦ SNOW_LOCAL` かつ `R_P + 0.02 ≦ |p| ≦ R_GLASS − 0.1`。
- `create`：置ける所に一様にばらまく（球の中の一様な点を作り、置ける所でなければ作り直す。8 回で決まらなければ、その点を中心から `R_GLASS − 0.2` の半径へ写す）。速さは中心向き `−S_FALL[i]·p̂`。
- 降り方は v97 のまま：目当ての速さ ＝ 中心向き＋横の ゆれ・`K_SNOW` で近づける・表面（`R_P + 0.01`）に着いたら止まり `SNOW_REST` 秒。
- **置き直し**（`respawn`）：①止まっている時間が尽きた ②**カメラから `SNOW_LOCAL` より遠い**（止まっている粒も）③`|p| > R_GLASS − 0.1`。置き直す所＝カメラのまわりの球の**上半分**（`(p − camP)·ĉamP ≧ 0`）の一様な点。置ける所でなければ作り直し、8 回で決まらなければ中心から `R_GLASS − 0.2` の半径へ写す（**決定** #46）。速さは中心向き、`rest = 0`。
- **ゆらす**（`shakeSnow`）：v97 のまま（全部の粒を外向き〔星の中心から〕に舞い上げる）。
- 球の空の部分（約 350 u³）に 2,000 粒＝v97 と同じくらいの濃さ。

### 3.6 町（`WORLD`・`SCENE`。`buildWorld()` が決まった手順で作り、深く凍らせる。計画書 §2）

1. **道**＝3 本の大円（v97 のまま）：道 0：n `(1,0,0)`・e1 `(0,1,0)`・e2 `(0,0,1)`／道 1：n `(0,0,1)`・e1 `(1,0,0)`・e2 `(0,1,0)`／道 2：n `(0,1,0)`・e1 `(0,0,1)`・e2 `(1,0,0)`。道の上の角 a の点 ＝ `cos a·e1 + sin a·e2`。点 p の道 k からの表面の距離 ＝ `R_P·asin(|p·n_k|)`。
2. **広場・村**＝ `WORLD.plazas` の並び `[+x, −x, +y, −y, +z, −z]`。村の番号 `vil` ＝ この番号 0〜5。
   - 村 v の広場 c を通る道は 2 本（`c·n_k = 0` の道。番号の小さい方を k1、大きい方を k2。**決定** #44）。
   - 村の**腕**（広場から出る道の向き）4 本：j＝0：道 k1 の `+t`・j＝1：道 k2 の `+t`・j＝2：道 k1 の `−t`・j＝3：道 k2 の `−t`。t は広場での道の接線 `−sin a_c·e1 + cos a_c·e2`（`a_c = atan2(c·e2, c·e1)`）。
   - 腕 j の上の、広場から表面の距離 s・道から横へ o（`+n` 側を正）の点：`q = cos(s/R_P)·c + sin(s/R_P)·t_j`、点 ＝ `normalize(cos(o/R_P)·q + sin(o/R_P)·n_k)`。
3. **置ける条件**（街灯の他のすべて。**決定** #45）：
   - どの道からも表面の距離 ≧ `max(STREET_CLEAR_U, r + ROAD_GAP)`
   - どの広場の中心からも表面の距離 ≧ `PLAZA_RAD_U + PLAZA_KEEP_U`（＝1.30）
   - もう置いた物（街灯・池を含む）のどれとも、表面の距離 ≧ `r_a + r_b + ITEM_GAP`
4. **置く順**（この順。どれも「置ける条件」を満たす物だけ）：
   1. **街灯 24**（条件なしで先に置く。v97 と同じ）：村 0〜5 × 腕 j 0〜3。s ＝ `LAMP_S_U`、o ＝ j が偶数で `+LAMP_OFF_U`・奇数で `−LAMP_OFF_U`。
   2. **村の候補**（村ごと 16）：s ∈ `HOUSE_S_U`（内 1.2 → 外 2.2）× 側 ∈ (+, −) × 腕 j 0〜3 を、**内外 → 側 → 腕 の順**に番号をふる（**決定** #44：番号順に取ると腕に片寄らない）。**道からの はなれ o は種類ごとに** `max(STREET_CLEAR_U, r + ROAD_GAP) + 0.02`（家 0.54・教会 0.67・大きな木 0.62・雪だるま 0.54・小さな木 0.54）。
   3. **教会**：村 2（+y）の候補を番号順に試し、置ける最初の物。
   4. **大きな もみの木**：村 4（+z）の候補を番号順に。
   5. **雪だるま 4**：村 1（−x）に 2 つ・村 5（−z）に 2 つ（候補を番号順に）。
   6. **こおった池**：村 3（−y）の広場 c から、腕 0 と腕 1 の間（`normalize(t_0 + t_1)` の向き）へ表面の距離 `POND_S_U` の点。半径 `POND_RAD_U` の置いた物として扱う（条件を確かめず置く。道から約 1.41 u・広場から 2.0 u で、置ける条件を満たす）。
   7. **家**：村 0〜5 の順に、村の候補を番号順に、その村で `HOUSES_PER_VIL` に届くまで（全部で `MAX_HOUSES` まで）。
   8. **村の小さな もみの木**：村 0〜5 の順に、残りの候補を番号順に、その村で `VIL_FIRS` まで。
   9. **林**：8 つの雪原（三角）の中心 `m = normalize(±1, ±1, ±1)`（並び：x, y, z の符号を `+++, ++−, +−+, +−−, −++, −+−, −−+, −−−` の順）ごとに、i ＝ 0〜`FOREST_N`−1 の点：半径 `ρ_i = FOREST_RAD_U[0] + (FOREST_RAD_U[1] − FOREST_RAD_U[0])·(i + 0.5)/FOREST_N`、角 `θ_i = i·2.39996`（黄金角）。m の接平面の基底 `b1 = normalize(n_y × m)`（m に平行なら `n_x × m`）・`b2 = m × b1` で、点 ＝ `cos(ρ_i/R_P)·m + sin(ρ_i/R_P)·(cos θ_i·b1 + sin θ_i·b2)`。置ける物だけ小さな もみの木。
5. **向き**：建物の前 f ＝「いちばん近い道の上の点」の方への接線（v97 のまま）。上は n。
6. **置けた数**（A が数えた。**決定** #57）：家 48（村ごと 8）・街灯 24・教会 1（村 2）・大きな木 1（村 4）・雪だるま 4（村 1 に 2・村 5 に 2）・小さな木 94（村 18・林 76）・**計 172**（灯りのある物 78）。村の道 `s`：+x・−x は [1, 2]、+y・−y は [0, 1]、+z・−z は [0, 2]。池の n ≒ (0.231, −0.945, −0.231)・rad 0.1333（radU 0.8）。

`WORLD = { R_P, streets: [3], plazas: [[x,y,z] ×6], villages: [{ n:[x,y,z], s:[k1, k2] } ×6], pond: { n:[x,y,z], rad, radU }, items: SCENE, people0: [N_PEOPLE] }`（`WORLD.items === SCENE`。`pond.rad` は **rad**〔＝ POND_RAD_U / R_P。render の地面の uniform にそのまま〕・`radU` は u。**決定** #47）。

**SCENE の 1 つ**（並び：教会・大きな木・雪だるま 0〜3・家 0〜47・街灯 0〜23・小さな木 0…。v97 の並びの順）：

```js
{ id, kind: 'church'|'tree'|'snowman'|'house'|'lamp'|'fir', v, vil, nx, ny, nz, fx, fy, fz, r, h, ayUp, reach, k, light }
```

| 種類 | id | 数 | r | h | ayUp | reach（表面の距離） | k（音の高さ） | light | 反応 | 音 |
|---|---|---|---|---|---|---|---|---|---|---|
| 教会 | `church` | 1 | 0.45 | 0.9 | 0.55 | 0.8 | 0 | true | 窓 4 つと鐘が光る・鐘が少しゆれる | `kane` |
| 大きな もみの木 | `tree` | 1 | 0.40 | 0.9 | 0.88 | 0.6 | 0 | true | 星が光る・飾りが下から順に | `suzu` |
| 雪だるま | `snowman0`〜`snowman3` | **4** | 0.22 | 0.55 | 0.42 | 0.5 | 0 | true | ぼうしを ちょっと持ち上げる | `snowman` |
| 家 | `house0`… | **48 まで** | 0.32 | 0.80 | 0.40 | 0.6 | 家の番号 % 5 | true | 窓 3 つ・前の光の輪 | `light(k)` |
| 街灯 | `lamp0`〜`lamp23` | **24** | 0.08 | 0.75 | 0.70 | 0.5 | 街灯の番号 % 5 | true | 電球・足もとの光の輪 | `light(k)` |
| 小さな もみの木 | `fir0`… | 残り | 0.25 | 0.70 | 0 | 0 | 0 | false | なし | なし |

- `vil`：村の物は 0〜5、林の木は −1。`v`：家は家の番号（models の `house(v)`）、ほかは 0。
- 物の大きさ（r・h）は **v97 のまま**（飛行視点の「大きく見える」はカメラの近さで出す）。

### 3.7 歩く人（`stepPeople`。18 人）

- 人 i（0〜17）は村 `v = floor(i / 3)`・その中の番号 `j = i % 3`。道 `s` ＝ j が 0・2 なら村の k1、1 なら k2（**決定** #44：広場を通る道は 2 本）。
- はじめの角 `a = a_c(s) + (j === 2 ? −1 : +1)·P_START_U / R_P`（`a_c(s)` は広場 c の、道 s の上の角）。
- 角の速さ `v = ±(P_SPEED[0] + (P_SPEED[1] − P_SPEED[0])·frac(i·0.618)) / R_P`（i が偶数で +、奇数で −）。**村を出て次の村まで歩いてよい**。
- 横のずれ `side = −sign(v)·P_SIDE_U / R_P`（rad。右側通行）。場所 ＝ `R_P·normalize(cos(side)·p(a) + sin(side)·n)`。
- 毎刻み・`ph`・ゆらす・`personPos(state, i, out)` の形は v97 のまま。`people: [{ s, a, v, side, ph, stopT }]`。

### 3.8 近づくと灯りがつく（`stepLights`。v97 のまま）

- 物 k ごとに、主役の足もとの向きと物の n の**表面の距離** `< reach_k` なら `lights[k].t = LIGHT_HOLD`。入った瞬間（`t < LIGHT_HOLD` かつ `cool ≤ 0`）だけ出来事を出し `cool = SOUND_COOL`：教会 → `kane`（`light` は出さない）・木 → `suzu`・雪だるま → `snowman`・家／街灯 → `light {id, kind, k}`。
- 外なら `t` を減らす。`lights: [{ id, t, cool }]`（SCENE と同じ順・同じ数）。

### 3.9 ゆらす（`input.shake === true` かつ `state.shakeT ≤ 0`。v97 のまま）

`shakeT = SHAKE_COOL`・`calm` でなければ `cam.shakeT = CAM_SHAKE_T`・`wobT = WOB_T`・`chick.hopT = HOP_T`・全員の `stopT = P_STOP`・`shakeSnow`・出来事 `shake`。ぜんたいのゆれの角と軸（カメラから星の中心への向き）は v97 のまま（render）。**くるっと 1 回転は render だけ**（§4.3）。

### 3.10 カメラ（`stepCam`・`camera()`。飛行視点。Node でテストできる）

#### 3.10.1 state

`cam = { Ux, Uy, Uz, Fx, Fy, Fz, alt, shakeT, back, up, pitch }`。`back = CAM_BACK`・`up = CAM_UP`・`pitch = CAM_PITCH`（rad）で始まる（**デバッグの `cam` だけが変える**。測るためだけ）。`alt` は主役の `altBase` で始まる。

#### 3.10.2 毎刻み（`stepCam`）

- `U` の目当て ＝ `mode === 'circle'` なら **目当ての点の向き `normalize(goal)`**、ほかは 主役の `u`。`U` を目当てへ `CAM_TAU_UP` で近づける（足して正規化＝nlerp）。
- `F`：`mode !== 'circle'` の間だけ 主役の `f` へ `CAM_TAU_FWD` で近づける。そのあと `F ← normalize(F − (F·U)U)`（長さ 1e-6 未満なら主役の f を写した物）。
- `alt` を主役の `altBase` へ `CAM_TAU_ALT` で近づける（**うねり・hop にはついていかない**＝画面の中でペンギンが上下にうねって見える）。
- `shakeT` を減らす。そのあと雪のための `camP`（§3.5）を出す。

#### 3.10.3 位置・見る点・上（`camera(state, out?) → { x, y, z, tx, ty, tz, ux, uy, uz }`。out を渡せば作り置きを書きかえる）

```
ra = R_P + alt                 κ = back / ra                rc = R_P + alt + up
Ûc = cos κ·U − sin κ·F         // カメラの場所の上（単位）
Fh = sin κ·U + cos κ·F         // カメラの場所の水平の前（単位・Ûc に直交）
P  = rc · Ûc                    // 位置（|P| = rc）
v  = cos(pitch)·Fh − sin(pitch)·Ûc      // 見る向き（pitch だけ下へ）
T  = P + 5·v                    // 見る点
up = sin(pitch)·Fh + cos(pitch)·Ûc      // 上（v に直交・長さ 1）
ゆれ（shakeT > 0 かつ calm でない）：o = a·(sin 53t, sin(41t+1), sin(47t+2))、a = CAM_SHAKE_A·min(1, shakeT/CAM_SHAKE_T)。P と T の両方に o を足す（**決定** #48：上の向きの直交を保つ）
```

- `back`・`up`・`pitch` が数でなければ CONST の値を使う。U・F は星の中心まわりの向きなので、**星の裏でも同じ式**（特別な扱いなし）。
- カメラの中心からの距離 ＝ `R_P + alt + up` ∈ [7.85, 8.70]（ゆれ込みで ±0.11）＜ `R_GLASS − 1`（9.0）。render は v97 と同じく `camera.position.set`・`camera.up.set`・`lookAt` だけ。
- **横長も同じ見る角**（`CAM_PITCH`）。計画書の「横長は 34°」はやめる（**決定** #35。下へ向ける角を小さくすると地平線が画面の下へ下がり、計画書の目当て「横長の地平線は上から 25〜32%」と逆になる）。横長の構図は render の `LAND_SHIFT`（§4.3）で合わせる。

#### 3.10.4 酔わないための数（GL7 で守る）

- 見る向き `v` の回る速さ ≦ 0.9 rad/s（ランダムな 60 秒の全部の刻み）。U ターン（TURN_MAX 1.3 で 2.4 秒）では `CAM_TAU_FWD 1.0` だと上限ぎりぎりの見込み（`1.3·(1 − e^−2.4)·cos 40° ≒ 0.9`）。試作で 1.0 は 0.97 rad/s と超えたので **`CAM_TAU_FWD` は 1.2**（0.82 rad/s・ペンギンへの角 最大 26.9°。1.5 なら 0.68 rad/s・28.6°。**決定** #50・#54）。
- circle の 6 秒で見る向きの変わり ≦ 20°（F を追わない・U は目当ての中心へ 0.45〜0.6 u 動くだけ）。

#### 3.10.5 構図の見込み（式から計算した値。**決定** #36。計画書 §1.1 の表の代わり）

既定の数（back 2.4・up 1.4・pitch 40°・ペンギン 1.3 倍）で、星の中心とカメラと主役を通る面の 2 次元で数えた値（render の `fitFov` §4.3・`PORT_SHIFT 0.20`・`LAND_SHIFT 0`）：

| | 値 |
|---|---|
| カメラ → ペンギン | 約 2.9 u。ペンギンは水平より約 34° 下（alt 0.45〜1.3 でも 33〜34°） |
| 地平線 | 水平より 42〜46° 下（`acos(R_P / rc)`） |
| ペンギンと地平線 | **ペンギンが地平線より 9〜13° 上**（うねり ±0.12 で ±3°）。空・雪山を背にする |
| 縦（393×852・430×932） | 縦の視野角 約 76.6°（横 40°）。地平線の y（NDC）0.06〜0.20（上から 40〜47%）・ペンギンの y 0.22〜0.37（上から 31〜39%）。ペンギンの体の幅は横幅の約 15%（ひれを広げて約 34%） |
| 横（852×393・932×430） | 縦の視野角 48°。地平線の y −0.25〜−0.01（上から 50〜63%）・ペンギンの y 0.04〜0.30。体の幅は横幅の約 5%（ひれ込み約 13%） |

- 計画書の「ペンギンは地平線のすぐ下」にするには、ペンギンの見下ろす角を地平線の角（43°）より大きくする必要があり、`CAM_BACK ≦ 1.4` になる（カメラ → ペンギン 2.0 u 以下で、ペンギンが縦の横幅の 50〜70% を占める）。ペンギン 1.3 倍・横幅 2 割前後とは同時に満たせない。**試作では計画書の案の数のまま作り、12/17 の写真と実機で PM・ユーザーが決める**（デバッグ `cam({ back, up, pitch })`・`scale({ k })` で試せる）。
- 横長は画面の下半分が地面・上半分が空とペンギン。地平線を画面のもっと上に出したいときは `LAND_SHIFT` を正へ（絵ぜんたいが上がる。地平線とペンギンが同じだけ上がるので、ペンギンが上のふちへ寄る。0.3 で地平線 0.05〜0.29・ペンギン 0.34〜0.60）。B は §4.3 の範囲（−0.2〜0.3）で写真を見て決め、決めた値をこの文書へ書く。

### 3.11 純ロジックの道具（v97 のまま）

| 関数 | 中身 |
|---|---|
| `raySphere(ox, oy, oz, dx, dy, dz, R) → t` | 近い方の交点までの距離。外れ・後ろ・数でない・d の長さ 0・o が球の中 なら −1（v97 のまま） |
| `personPos(state, i, out) → out` | §3.7（`out = { x, y, z, fx, fy, fz, ux, uy, uz, ph, stop }`） |
| `placeChick(state, x, y, z) → bool` | 主役を向き (x,y,z) の上空へ置く（`altBase = ALT_CRUISE`・alt は §3.3.2 の式）。カメラの U・F・**alt** も合わせる・`glideT = 0`・`mode = 'wander'`・`pickPoi`。数でない・長さ 0 なら false |

---

## 4. 部品と約束

### 4.1 ファイルと担当（モデル）

| ファイル | 中身 | 担当（モデル） |
|---|---|---|
| `games/snowglobe/logic.js` | `window.SnowLogic`（§3）。ふつうの script＋末尾で `module.exports` | A（Opus） |
| `tests/cases/snowglobe-logic.mjs` | GL（§8.1） | A（Opus） |
| `games/snowglobe/render.js` | ES module。`window.SnowRender`・`snowrender` の知らせ（§4.3） | B（Opus） |
| `games/snowglobe/models.js` | ES module。部品の形（§4.4） | M（Sonnet） |
| `games/snowglobe/main.js`・`index.html` | つなぎ・DOM（§4.6・§4.7）。**input.js は触らない** | C（Sonnet） |
| `common/sfx.js`（snowglobe の分だけ）・ルート `index.html`（snowglobe の行と ART だけ） | §4.8・§4.9 | D（Sonnet） |
| `tests/cases/snowglobe-ui.mjs`・`tests/mutants/mutate.mjs`（snowglobe の行）・`tests/run.mjs`（GL・GW の題）・`tests/README.md`・`tests/design.md` | GW・MG（§8） | E（Sonnet） |
| `common/version.js`・`sw.js` の `CACHE_VERSION` | 版上げ（§9） | F（Haiku。書いた命令のほかの道具〔会話を作る・メッセージを送る・予定を作るなど〕は使わない） |
| `docs/snowglobe-contract.md`・`docs/handoff.md`・`CLAUDE.md` の 17 行目（snowglobe の説明） | 約束・引き継ぎ | PM（Opus） |

- `vendor/` と `sw.js` の `APP_FILES` は変えない。読み込みの順（index.html）は v97 のまま。
- A・B・M・C・D は同時に始める。B は A ができるまで、§4.2 の形の偽の state（R_P 6・§3.10.3 の式だけ写す）で描いてよい。E は A〜C のあと。

### 4.2 SnowLogic（A）

```js
SnowLogic.CONST / SnowLogic.WORLD / SnowLogic.SCENE      // 凍らせる（WORLD.items === SCENE）
SnowLogic.create(seed, { calm, snow }) → state
SnowLogic.step(state, input, dt) → events[]               // input = { tap, tx, ty, tz, shake, next }（v97 のまま）
SnowLogic.camera(state, out?) → { x, y, z, tx, ty, tz, ux, uy, uz }   // §3.10.3
SnowLogic.raySphere(ox, oy, oz, dx, dy, dz, R) → t
SnowLogic.personPos(state, i, out) → out
SnowLogic.placeChick(state, x, y, z) → bool
SnowLogic.loadHelp(raw) → bool                             // "1" だけ true
SnowLogic.setSnowCount(state, n) → n                       // 0〜3000。置き方は §3.5 の create と同じ
```

公開する物は**この 11 個だけ**（`Object.freeze`。v97 のまま）。

**state**（数はどれも有限。`step` のあとも必ず有限）：

```js
{ v: 3, t, acc, rng, calm,                                // v は 2 → 3（形が変わった。決定 #49）
  mode,                                                   // 'wander' | 'go' | 'circle'
  goal: { x, y, z, k, t },
  recent,                                                 // Int16Array(POI_RECENT)。空きは −1
  wph1, wph2,
  chick: { q, alt, altBase, speed, yawRate, ph, tiltT, hopT,
           sw, swA, swT, pitch, glideT, glideNext,        // 増える（§3.3.3）
           x, y, z, ux, uy, uz, fx, fy, fz },
  cam: { Ux, Uy, Uz, Fx, Fy, Fz, alt, shakeT, back, up, pitch },   // d・beta は消える
  snow: { n, pos, vel, rest },
  lights: [{ id, t, cool }],                              // SCENE と同じ順
  people: [{ s, a, v, side, ph, stopT }],                 // 18 人
  shakeT, wobT }
```

- `create` のはじめの値：`sw = 0`・`swA = SWIM_A_WANDER`・`swT = SWIM_T_WANDER`・`pitch = 0`・`glideT = 0`・`glideNext = rand(GLIDE_EVERY)`・`cam.alt = altBase`・`cam.back/up/pitch` ＝ CONST。
- **repair**（step のはじめ）：v97 の項目に足す：`sw` が数でない → 0／`swA` が数でない・負 → `SWIM_A_WANDER`／`swT` が数でない・0.2 以下 → `SWIM_T_WANDER`／`pitch` が数でない → 0（±`PITCH_MAX` に切る）／`glideT` が数でない・負 → 0／`glideNext` が数でない・負 → `GLIDE_EVERY[0]`／`cam.alt` が数でない → 主役の `altBase`（`[ALT_MIN, ALT_MAX]` に切る）／`cam.back`・`cam.up`・`cam.pitch` が数でない → CONST。
- **step の順**：v97 のまま（①tap → next → shake ②刻みごとに `stepFly` → `stepLights` → `stepPeople` → `stepCam`（＋`camP`）→ `stepSnow` → 時間の減る数 → `t += STEP`）。

**events**（v97 のまま。増えない）：

| type | 形 | いつ |
|---|---|---|
| `go` | `{ type:'go', x, y, z, k }` | タップを受け付けたとき |
| `light` | `{ type:'light', id, kind, k }` | 家・街灯に入った瞬間 |
| `kane` | `{ type:'kane', id }` | 教会 |
| `suzu` | `{ type:'suzu', id }` | 大きな もみの木 |
| `snowman` | `{ type:'snowman', id }` | 雪だるま |
| `shake` | `{ type:'shake' }` | ゆらす が効いたとき |

**反応の表**（どれも責めない・急かさない）：

| きっかけ | 反応 | 音 |
|---|---|---|
| 地面をタップ | ペンギンがそこへ泳いでいく（速め・ひれのリズムも速く）・目当てに小さな輪・着くと 6 秒 くるっと回る | **`swim`**（ふわっ） |
| 家・街灯 | 窓・電球に灯り・光の輪。30 秒ついて 1.5 秒で消える | `light(k)` |
| 教会 | 窓 4 つと鐘が光り、鐘が少しゆれる | `kane` |
| 大きな もみの木 | 星が光り、飾りが下から順に光る | `suzu` |
| 雪だるま | ぼうしを ちょっと持ち上げる | `snowman` |
| ゆらす | ぜんたいが ゆれる・雪が舞う・ペンギンが跳ねて**くるっと 1 回転**（calm は回らない）・人が見上げる・カメラが 0.4 秒ゆれる | `shake` |

### 4.3 SnowRender（B）

```js
SnowRender.ok / SnowRender.ready / SnowRender.reason      // v97 のまま
const r = SnowRender.create(canvas, { calm });            // 作れないときは throw
r.resize(cssW, cssH)
r.frame(state, events, dt)
r.pick(clientX, clientY) → { x, y, z } | null             // v97 のまま（空・山・ガラスは null）
r.project(x, y, z) → { x, y }                             // logic の座標 → NDC（v97 のまま）
r.stats() → { calls, triangles, points, transparent, lights, pointLights, shadow, dpr, drawMs, snow,
              geometries, textures, chunks, chunksVisible, glows, movers }   // chunks＝12・chunksVisible を足す
r.setScale(k)                                             // 足す：ペンギンの見た目の倍率（0.8〜2.0 に切る。測るためだけ。影も合わせる）
r.setDpr(n) / r.dispose()                                 // v97 のまま
// 返す物：{ resize, frame, pick, project, stats, setScale, setDpr, dispose, renderer, scene, camera }
```

**定数**（render の中。**案**）：

| 名前 | v97 | v98（案） |
|---|---|---|
| `R_GLASS` | 4.0 | **10.0**（`CONST.R_GLASS` を読む） |
| `NEAR`・`FAR` | 0.1・35 | **0.05・45** |
| `HFOV_PORT` | — | **40°**（縦長：横の視野角。`vfov = 2·atan(tan 20° / aspect)`） |
| `VFOV_LAND` | — | **48°**（横長） |
| `PORT_SHIFT` | 0.12 | **0.20**（縦長：NDC で絵を上へ。投影行列のレンズのずらし） |
| `LAND_SHIFT` | — | **0**（横長のレンズのずらし。B が写真で −0.2〜0.3 の間で決めてよい。**決定** #35） |
| `BANK` | 0.35 rad | **0.6 rad**（`tiltT ×` これで体を外へ傾ける） |
| `SNOW_SIZE`・`SNOW_MAX_PX` | 0.038・5 | **0.03**・5 |
| `SNOW_FADE` | — | **[4.5, 5.5] u**（カメラからの距離。4.5 で 1 → 5.5 で 0 に粒を小さく。頂点シェーダー） |
| `SKY_R` | — | **32**（空の球の半径。中心は原点） |
| `CHUNK_PAD` | — | **38°**（区画の半径の余り） |
| `STAR_CUT` | — | **8°**（地平線からこの高さより下の夜空の星を捨てる） |
| `MOUNT_MAX` | — | **7°**（雪山のいちばん高い所。地平線から） |
| `AURORA_BAND` | — | **地平線から 10〜30°**（**決定** #37） |
| `MOON_H`・`MOON_AZ` | — | **地平線から 22°・見る向きから左へ 12°**（**決定** #38） |
| `MOON_I` | 1.7 | **1.9**（月の光） |
| `GLOW_SEG` | 20 面 | **8 面**（`OctahedronGeometry(1, 0)`） |
| `PLANET_DETAIL` | 10 | **16**（`IcosahedronGeometry(6, 16)`＝5,780 三角形） |

- **pickModels**：`typeof c.penguin === 'function' && typeof c.planet === 'function'`。だめなら `announce(false, 'models')`。
- **視野角**（`fitFov`。作り直し）：縦長（aspect < 1）は `vfov = 2·atan(tan(HFOV_PORT/2) / aspect)`＋`PORT_SHIFT`、横長は `vfov = VFOV_LAND`＋`LAND_SHIFT`（投影行列 `elements[9] = −shift`・`projectionMatrixInverse` も直す。pick・project は同じ行列を使う）。`PORT_FILL`・`LAND_FILL`・`BOTTOM_FIT`・`bottomTan` は消す。
- **frame**：`logic.camera(state, 作り置き)` → `camera.position.set`・`camera.up.set`・`lookAt`（v97 のまま）。
- **地面の材質の uniform**：`uW = STREET_W_U / R_P`・`uPR = PLAZA_RAD_U / R_P`・`uPond.w = WORLD.pond.rad`（rad）。
- **動かない景色＝12 区画**（**決定**：第 2 版 #18 の「1 つにまとめる」を戻す）：
  - 区画の中心の向き ＝ 正十二面体の 12 の面の向き（＝正二十面体の頂点 `(0, ±1, ±φ)・(±1, ±φ, 0)・(±φ, 0, ±1)` を正規化。φ＝(1+√5)/2）。`chunkOf(n)` ＝ n といちばん内積の大きい区画。
  - 星の表面の三角形（重心の向き）・物（n）・物の丸い影を、区画ごとの形へ結合。区画ごとに `boundingSphere` を正しく作る（three.js の視錐台カリングが後ろを省く）。
  - 毎コマ `updateChunks()`：`uUp ＝ カメラの位置の単位ベクトル`、区画の向き c と uUp の角 ＞ `acos(R_P / |カメラ|) + CHUNK_PAD` なら `visible = false`。**見える区画は 3〜6**（計算で確かめた。計画書の「3〜5」は 6 になりうる。**決定** #51）。
  - `stats().chunks === 12`・`stats().chunksVisible` ＝ visible の区画の数。
- **星の表面**：`M.planet({ R: 6, streets, width: STREET_W_U/R_P, plazas, plazaRad: PLAZA_RAD_U/R_P, pond: { n, rad: WORLD.pond.rad } })`。地面の色は v97 と同じく地面の材質（Lambert＋`onBeforeCompile`）がフラグメントで塗る。
- **灯り**：v97 のまま（InstancedMesh 1 つ）。形だけ 8 面に。
- **動く小物**（1 つの形・毎コマ頂点を書きかえる）：**人 18・雪だるまの ぼうし 4・教会の鐘 1・ペンギンのひれ 2**。`stats().movers === 18`（人の数）。
- **ペンギン**（体の Mesh 1 つ＝描く回数 1。ひれは動く小物）：
  - 置き方の順：`basis(u, f)` で足もとへ → **ピッチ**（体の左の軸 +X まわりに `−pitch`。pitch > 0 で頭が上）→ **バンク**（前の軸 +Z まわりに `tiltT × BANK`。v97 と同じ向き）→ **ゆらすの 1 回転**（`hopT > 0` かつ calm でない間、+Z まわりに `2π·(1 − hopT/HOP_T)`）→ 大きさ `CHICK_SCALE`（`setScale` で上書き）。
  - **ひれ**：side ＝ ひれの付け根の x の符号（flipL＝+1・flipR＝−1）。`a = 0.85·sin(ph) + 0.25·sin(2·ph)`（上へが正）・`b = 0.3·cos(ph)`（後ろへが正）。**滑空中**（`glideT > 0`）は `a = −0.2`・`b = 0.5` へ 0.3 秒で近づける。ひれの回転 ＝ 付け根で `rotation.set(0, b·side, a·side)`（体の座標）。
  - 足は体の形にくっついている（動かさない。**決定** #40）。
  - 丸い影：v97 のまま（足もとの星の表面・高いほど小さく）。半径 `0.2 × 倍率`。
- **雪**：`bindSnow`・`updateSnow` は v97 のまま。`matSnow` の頂点シェーダーに `uCam`（カメラの位置。world の座標）を足し、カメラからの距離で `SNOW_FADE` の幅だけ粒を小さく。
- **空の球**（新・不透明 `ShaderMaterial`・`SphereGeometry(SKY_R, 24, 12)`・`BackSide`・`depthWrite: false`・`renderOrder = −1`・`frustumCulled = false`・**scene に直接**〔ゆれない〕・中心は原点。**決定** #39）：
  - フラグメントは向き `d = normalize(vWorld − cameraPosition)` で塗る。uniform：`uUp`（カメラの位置の単位ベクトル）・`uDip`（`acos(R_P/|カメラ|)`）・`uMoon`（月の向き）・`uT`（時間。calm は 0 のまま＝オーロラが止まる）。
  - 地平線からの高さ `e = asin(d·uUp) + uDip`（rad。0 が地平線）。
  - **夜空**：e が 0 の近くは少し明るい紺（`#1a2a5a`）→ 上は こい紺（`#070d24`）。
  - **雪山**：`m(d) = 0.5 + 0.5·Σ_{i=1..4} a_i·sin(k_i·d + φ_i)`（k_i は決まった 3 次元の向き×周波数 3〜9・Σa_i ≦ 1）。`0 ≦ e ≦ m(d)·MOUNT_MAX` が山。山の上 3 割は雪の白（`#dfe6f2`）・下は こい青灰（`#2a3550`）。
  - **オーロラ**：e が `AURORA_BAND`（10〜30°）の帯の明るさ × 世界の向き d の波（`sin(k1·d + 0.03·uT)·sin(k2·d)` の形を 3 つ足す）。緑（`#4dffa8`）、帯の上のふちだけ うすい紫。**空の色に足して不透明で出す**。
  - **三日月**：`uMoon` のまわりに、円 2 つの差（光る円 − 少しずらした円）で三日月＋まわりのうすい光。
  - `scene.background` は使わない（clear の色は夜空の地平線の色）。
- **月の向き `uMoon`**（**決定** #38）：カメラの場所の上 `Ûc`・水平の前 `Fh`・左 `Lh = Ûc × Fh` から、高さ `h = MOON_H − uDip`（水平からの角）・左へ `MOON_AZ`：`uMoon = normalize(cos h·(cos MOON_AZ·Fh + sin MOON_AZ·Lh) + sin h·Ûc)`。**月の光**（DirectionalLight）は 位置 ＝ カメラの位置 ＋ 20·uMoon・照らす先 ＝ 星の中心・強さ `MOON_I`。半球の光は v97 のまま。
- **夜空の星**（Points）：v97 のまま（`M.sky(220)`・全方向・半径 20〜24・scene に直接）。点のシェーダーで、カメラからの向きの地平線からの高さが `STAR_CUT` より下の星を discard（`uUp`・`uDip` を足す）。
- **ガラス**（中から見る。`ShaderMaterial` 1 つ・**`BackSide`**・`transparent`・`depthWrite: false`・最後に描く・`world` に入れる・`SphereGeometry(R_GLASS, 32, 24)`）：
  - 斜めほど白い：`a = 0.01 + 0.22·(1 − |n·v|)^3`（n＝ガラスの法線・v＝カメラへの向き）。
  - **光の弧 2 本**（世界に固定）：法線 `g1 = normalize(0.6, 0.8, 0.0)`・`g2 = normalize(−0.3, 0.5, 0.8)` の 2 つの大円の近く（`|p̂·g| < 0.02`）を 明るさ 0.25 で細く光らせる（飛ぶとゆっくり空を横切る）。
  - 地面より下は、地面が先に描かれて深さで隠れる。
- **光 2 つ**：`HemisphereLight`＋`DirectionalLight`（月）。点光源なし・影なし・後処理なし・`antialias: false`・霧なし。
- **pick**：v97 のまま（カメラは星の外・ガラスの中なので `raySphere(…, R_P + 0.02)` の「o が球の中」に当たらない）。空・山・ガラスのタップは null。
- 消す：`PORT_FILL`・`LAND_FILL`・`BOTTOM_FIT`・`bottomTan`・ひよこの 3 つの Mesh・`wing()`・ガラスの「画面に固定の光の筋」・`scene.background`。
- 残す：`announce`・`probeWebGL2`・`init`・`Bucket`・`asArrays`・`addGeo`・`pushCap`・`setDpr`・`dispose`・`makeDotTexture`・`updateWobble`（軸はカメラの見る向き）・`pick`・`project`・`snowrender` の知らせ。

### 4.4 SnowModels（M。three.js の `BufferGeometry` を返す。position・normal・color・index なし・頂点の色）

| 関数 | 扱い | 返す物・中身 |
|---|---|---|
| `part`・`merge(list)`・`prism` | 残す | v97 のまま |
| `chick()` | **消す** | |
| `penguin()` | **足す** | `{ body, flipL, flipR, flipPivotL:{x,y,z}, flipPivotR:{x,y,z} }`（下の表） |
| `house(i)` | 直す | v97 のまま＋**屋根の雪の板**（白い薄い板を屋根の両面に。+12 三角形以内）。高さ 0.80 以下のまま |
| `snowman()` | 直す | 球の分割 10×7 → **8×6**（約 300 三角形）。`{ body, hat, hatBase }` のまま |
| `planet(o)` | 直す | `IcosahedronGeometry(R, 10)` → **`(R, 16)`**。法線は球の向き（v97 でもう球の向き。変えない。**決定** #52）。`width`・`plazaRad`・`pond.rad` は **rad** で受け取る（render が ÷R_P して渡す） |
| `church`・`tree`・`fir`・`lamp`・`star`・`person(i)`・`sky(n)` | 残す | v97 のまま |

**penguin() の形**（泳ぐ姿勢。**原点＝お腹のいちばん下**・前＝+z・背＝+y・左＝+x。**決定** #41）：

| 部品 | 形 | 色 |
|---|---|---|
| 体 | のびた楕円の球（球 12×8 を 長さ z 0.40・高さ y 0.22・幅 x 0.24 に伸ばす）。中心 `(0, 0.11, 0)`。頭は前の方（目・くちばし を前の上に付ける） | 背と頭は黒 `#1d2330`。**頂点の y が 0.10 より下（お腹）と、ほお**は白 `#f4f6fb` |
| くちばし | 円錐 6 面（先を +z へ）。付け根 `(0, 0.13, 0.19)`・長さ 0.06 | だいだい `#f39a2b` |
| 目 2 | 白い小球（半径 0.018・8×6）＋黒い点（半径 0.010・8×6）。`(±0.06, 0.16, 0.15)` | 白・黒 |
| 足 2 | 体の後ろに**後ろへ流した小さな三角**（`(±0.04, 0.05, −0.20)` から −z へ 0.06）。**体に結合**（別の部品にしない） | だいだい `#f39a2b` |
| ひれ `flipL`・`flipR` | 先細の平たい箱：**外向き（±x）の長さ 0.16・前後（z）の幅 0.07・厚み（y）0.04**（計画書の「0.04×0.16×0.07」をこう読む。**決定** #41）。**付け根が原点**、flipL は +x へ・flipR は −x へ伸びる | 黒（下の面だけ灰 `#5a6070`） |
| ひれの付け根 | `flipPivotL = { x: 0.11, y: 0.12, z: 0.06 }`・`flipPivotR = { x: −0.11, y: 0.12, z: 0.06 }`（flipL は**体の左＝+X**。§3.2 の基準の形に合わせる。v97 の `wingL` は −X だった。**決定** #41） | |

- 体（くちばし・目・足を含む）約 600 三角形・ひれ 1 枚 約 12〜40 三角形。高さ（y の最大）は 0.22 以下（`CHICK_H`）。
- 大きさは render が `CHICK_SCALE`（1.3）倍。

### 4.5 SnowInput（C。**変えない**。v97 のまま）

```js
const detach = SnowInput.attach({ canvas, shakeBtn }, { onTap(clientX, clientY), onShake(), onHelp(), onNext() });
SnowInput.state() → { taps, pointers, lastTap: { x, y } }
```

タップ（`TAP_SLOP 12` px・`TAP_MS 600` ms・指 1 本）・`#shakeBtn`（`SHAKE_LOCK 1.0`）・キーボード（X・？・Enter）・ドラッグは何もしない。

### 4.6 DOM（C。`games/snowglobe/index.html`）

| 場所 | 変える前 | 変えた後 |
|---|---|---|
| `<title>`・`h1` | ひよこの スノードーム | **ペンギンの スノードーム** |
| `og:title` | ひよこの スノードーム｜ゆびあそび | **ペンギンの スノードーム｜ゆびあそび** |
| `meta description`・`og:description` | 広告なし・登録なし。ちいさな ほしの まちを、ひよこが ふわふわ… | **広告なし・登録なし。ゆきの ほしの まちの うえを、ペンギンが すいすい およぐよ。タップした ところへ いくよ。** |
| `canvas#dome` の aria-label | ちいさな ほしの スノードームと ひよこ | **ゆきの ほしの スノードームと ペンギン** |
| `dl.howto` | ひよこ／タップ／あかり／ゆらす | 下の 5 行 |

- `dl.howto`（字 14px 以上・ひらがな）：
  - **ペンギン**：ペンギンは じぶんで すいすい およぐように とんでいくよ。みているだけでも いいよ。
  - **タップ**：まちの すきな ところを タップすると、そこへ およいでいくよ。
  - **あかり**：ペンギンが ちかづくと、まどや がいとうに あかりが ともるよ。きょうかいの かねも なるよ。
  - **ゆらす**：［ゆらす］を おすと、スノードームが ゆれて ゆきが まうよ。（v97 のまま）
  - （小さく）キーボードなら X で ゆらす・Enter で つぎの ばしょへ。（v97 のまま）
- そのほか（`#topBar`・`#backBtn`・`[data-cmd="help"]`・`#soundBtn`・`#stage`・`#pad` > `#shakeBtn`〔右下 64px〕・`#helpOverlay`・`[data-cmd="help-ok"]`・`#noGlCard`・`#noGlBack`）は **v97 のまま**。

### 4.7 main.js（C）

- `handleEvents`：`go` → **`sfx.play("swim")`**（ほかは v97 のまま：`light`→`light(e.k|0)`・`kane`・`suzu`・`snowman`・`shake`）。
- 先頭のコメント・`goto` の説明：「ひよこ」→「ペンギン」。
- 入力・ループ・隠れたら止める・あそびかた・WebGL の案内・コンテキスト（§6.2）・保存・けいそく（`bench`。タップの 10 点は `R_P·normalize` で R_P 6 にそのまま合う）は **v97 のまま**。
- **デバッグの命令**（`?debug=1`）：

| 命令 | 引数 | 中身 |
|---|---|---|
| `stats`・`bench`・`dpr`・`snow`・`tap`・`lightall`・`shake`・`seed`・`advance` | v97 のまま | `stats` の render に `chunksVisible` が増える |
| `goto` | `{ x, y, z }` | v97 のまま（`placeChick`）。説明「ペンギンを その向きの上空へ置く」 |
| `cam` | **`{ back, up, pitch }`** | **変わる**：`state.cam.back`（1.2〜5 に切る）・`state.cam.up`（0.5〜3 に切る）・`state.cam.pitch`（**度**で受け取り 10〜70° に切って rad で入れる）。返す物 `{ back, up, pitch（度） }`。**測るためだけ**（既定は変えない。up を大きくするとガラスの外へ出ることがある） |
| `scale` | **`{ k }`** | **足す**：`renderer.setScale(k)`（0.8〜2.0）。返す物 `{ k }`。測るためだけ |

- **テスト用の窓口** `window.__snow`（`window.SnowTest` も同じ物）：v97 のまま。ただし `project()` だけ変わる（**決定** #53）：

```js
project() → { chick: {x, y}, horizon: {x, y} }   // NDC。render.project が無ければ null
//  chick   ＝ 主役の足もと ＋ 上 × 0.5·CHICK_H·CHICK_SCALE（体の真ん中）
//  horizon ＝ カメラの真正面の地平線の点：camera() の位置 P・見る点 T から
//            Ûc = P/|P|・Fh = normalize((T−P) − ((T−P)·Ûc)Ûc)・θ = acos(R_P/|P|)
//            H = R_P·(cos θ·Ûc + sin θ·Fh)
//  （v97 の center・left・right・bottom は消す）
```

### 4.8 保存・効果音（D）

- **保存**：v97 のまま（`snowglobe.help` の 1 つだけ。`"1"` だけ有効）。
- **効果音** `YubiSfx.create("snowglobe")`：**`swim`**（足す：タップの「ふわっ」。サイン波 220 → 330 Hz へ上がる・0.25 秒・vol 0.04・やわらかい立ち上がり〔約 0.04 秒〕。sfx.js の小道具に音程の上がる音が無ければ、snowglobe の表の中で発振器を直接使ってよい。ほかのゲームの音は変えない）・`light(k)`・`suzu`・`snowman`・`kane`・`shake`（v97 のまま）（＋共通の `start` `toggle`）。**`flap` は消す**。
- `GAP_SNOW = { swim: 0.2, light: 0.6, suzu: 0.8, snowman: 0.8, shake: 0.9, kane: 1.5 }`。
- `common/sfx.js` 先頭のコメント（19 行目）と SNOWGLOBE の表のコメント（785 行目）：「ペンギンの スノードーム（swim/light(k)/suzu/snowman/kane/shake。start/best/toggle は共通）」。

### 4.9 メニュー（D。ルート `index.html`）

`GAMES` の snowglobe の行（コメントも「ペンギンの スノードーム」に）：

```js
{ name: "ペンギンの スノードーム", desc: "ゆきの ほしの まちを、ペンギンが すいすい。タップした ところへ およいでいくよ（iPhone 15 いじょう）", url: "games/snowglobe/", noBest: true, art: "snowglobe", tag: "しさくちゅう" }
```

- `tag` は **v98（12/17）は つけたまま、v99（12/23）で外す**。
- 絵 `snowglobe`（ART）：ガラスの球の中の**大きな雪の星の上の方**（家 3・教会・木）と、上に**ペンギン**（黒い楕円＋白いお腹＋だいだいのくちばし）・空にオーロラの緑の弧 1 本と三日月。ひよこは消す（コードだけ）。

---

## 5. 描画の軽量化（ユーザー決定 2026-12-15「描画処理を軽くするための取り組みは、段階的にしてください。まずは１～３までの取り組みにしましょう」）

### 5.1 第 1 段階（v98・v99 に入れる）

- ① 描く数を減らす：**12 区画と視錐台カリング**（星の裏・カメラの後ろを描かない）・最初から面の少ない形・雪の上限 3000。
- ② まとめて描く：灯りは `InstancedMesh` 1 つ・動く小物（人・ぼうし・鐘・ひれ）も 1 つ・影と光の輪と目印も 1 つ・雪は `Points` 1 回・**材質 7 つまで**（Lambert〔ペンギン・動く小物〕／地面の材質〔区画・影と光の輪〕／Basic〔光る物〕／Points〔雪〕／Points〔星〕／ガラスの Shader／**空の球の Shader**）。
- ③ 1 画素の計算を軽く：影なし（丸い影の絵）・光 2 個・半透明はガラス 1 枚・後処理なし・`antialias: false`・霧なし。
- 共通：物理の固定刻み・裏で止める・毎コマ new しない。

**見積もり**（GW11 の上限：描く回数 **16 以下**・三角形 **2 万以下**・半透明 **1**・光 **2**）：

| 描く物 | 回数 | 三角形（見込み） | 半透明 |
|---|---|---|---|
| 空の球（不透明シェーダー） | 1 | 約 530 | 0 |
| 動かない景色（12 区画のうち見える 3〜6、さらに視錐台で減る） | **3〜6** | 全体 約 24,000（星 5,780＋家 48×152＋教会 500＋木 100＋小さな木 90×60＋街灯 24×100＋雪だるま 4×300＋丸い影）÷12 × 見える数 ＝ **最大 約 12,000** | 0 |
| 灯り（InstancedMesh・8 面） | 1 | 約 190×8 ＝ 1,500 | 0 |
| 木の星（InstancedMesh） | 1 | 40 | 0 |
| 動く小物（人 18・ぼうし 4・鐘 1・ひれ 2） | 1 | 約 2,350 | 0 |
| ペンギンの体 | 1 | 約 600 | 0 |
| 光の輪（家 48＋街灯 24）・丸い影・タップの目印 | 1 | 約 1,300 | 0 |
| 雪（Points） | 1 | 点 2,000 | 0 |
| 夜空の星（Points） | 1 | 点 220 | 0 |
| ガラス（中から・BackSide） | 1 | 1,472 | **1** |
| **合計** | **12〜15**（上限 16） | **最大 約 19,800**（上限 2 万。**余りが少ない**。**決定** #51） | **1** |

- 三角形が 2 万に近いので、B は GW11 で測り、超えたら次の順で減らす（1 つずつ）：①光の輪の円の分け数 `CAP_SEG` 14 → 10 ②小さな木 60 → 40 三角形（M）③星の表面の分割 16 → 14 ④`CHUNK_PAD` 38° → 30°（描く回数も減る）。どれを入れたかこの文書へ書く。
- 塗る画素：空の球（画面の 4〜6 割・sin 約 15 回）＋ガラス（同じ所を 1 回）。
- **iPhone 15 以降で 60fps の見込み**：三角形・描く回数・半透明が v97 と同じくらい。v97 の［けいそく］の 1 行と比べる。

### 5.2 第 2 段階（実機で測って必要なときだけ）

進む条件（iPhone 15 以降の実機で、どれか 1 つ）：①［けいそく］60 秒の平均が 55fps 未満 ②1 秒ごとの fps が 45 未満の秒が 3 回以上 ③10 分で本体が熱くなる・画面が暗くなる ④ユーザーが「カクカクする」「重い」と言う。進むときは PM が計画書に書き、ユーザーに 1 行で知らせてから、次の順に 1 つずつ：

1. ピクセル比の上限 3 → 2
2. 空の球のオーロラを 3 波 → 1 波・星の表面の分割 16 → 12
3. 動的な解像度
4. 雪 1400 → 1000（v99 で既定を 2000 から 1400 に減らしたので、次の段はここから）

### 5.3 測り方（v97 のまま）

`?debug=1` の `stats`・［けいそく］。クラウドの Playwright は性能の目安に使わない。テストは決まった数の上限（GW11）と Node の物理の時間（GL10）で見る。

---

## 6. 対象端末と、動かない環境の扱い（v97 のまま）

### 6.1 対象

iPhone 15 以降で快適（60fps が目安）。必須サイズは iPhone 15（393×852・852×393）と 15 Plus／Pro Max（430×932・932×430）。iPad・SE は参考（崩れない・メニューへ戻れる）。

### 6.2 WebGL が使えないとき

v97 のまま（①webgl2 が作れない ②`render.js` が 8 秒たっても知らせない ③`SnowRender.create` が例外 ④遊んでいる途中に `webglcontextlost` → 見えている間だけ 5 秒数えて `#noGlCard`。復帰・遅れて来たときの閉じ方も v97 のまま）。

### 6.3 オフライン

`sw.js` の `APP_FILES` の snowglobe の 9 つは v97 のまま（**ファイルが増えない**：空のシェーダーも ペンギンも既存のファイルの中）。版上げで `CACHE_VERSION` だけ変わる。

---

## 7. 触るファイル（まとめ）

§4.1 の表のとおり。input.js・vendor・`sw.js` の `APP_FILES` は誰も触らない。

---

## 8. テスト

### 8.1 GL（Node で logic.js を `require`。担当 A。すべて smoke・GL10 だけ full）

| 番号 | 扱い | 中身 |
|---|---|---|
| GL1 | 直す | 公開する物 11 個・state の形（§4.2：`v === 3`・chick の `sw` `swA` `swT` `pitch` `glideT` `glideNext`・cam の `alt` `back` `up` `pitch`、`d` `beta` は無い）・決定的・dt の分け方で同じ・ちがう種でちがう雪・`Math.random` を呼ばない |
| GL2 | 直す | 入力なし 120 秒：①alt ∈ [ALT_MIN, ALT_MAX] ②speed ≧ 0.3 ③寄り道 4 か所以上・同じ所へ続けて行かない ④40 秒以上 着かないことが無い ⑤どの 3 秒でも **alt − altBase（うねりそのもの）**の幅 ≧ 0.1（**滑空中、または滑空が終わって 1 秒以内を含む 3 秒は除く**。**決定** #43・#56）⑥`ph` が進む（滑空中は止まってよい。1 回の止まりは 2.5 秒以下）。dt は 1/120 で回す（**決定** #58） |
| GL3 | 残す | 球面の決まり（R_P が 6 になるだけ） |
| GL4 | 直す | 時間の式「表面の距離 ÷ V_GO ＋ 5 秒」は同じ・③着いたら 6 秒 circle・目当てから **1.25** 以内（**決定** #55）・⑨`V_CIRCLE/TURN_MAX ≦ ARRIVE`（0.423 ≦ 0.45） |
| GL5 | 残す | `raySphere` |
| GL6 | 直す | 種 20（full は 200）× 60 秒：頭（足もと＋`CHICK_H·CHICK_SCALE`）がいつも中心から **9.85** 以内・物のふち＋0.10 の中では alt ≧ h＋0.2・数が有限 |
| GL7 | **作り直す** | ①カメラの中心からの距離が `[R_P+ALT_MIN+CAM_UP−0.15, R_P+ALT_MAX+CAM_UP+0.15]`、いつも `R_GLASS − 1` より内 ②カメラの足もとの向きから `r_k + 0.3` 以内の物 k で `|P| − R_P − h_k ≧ 0.5`（家にめり込まない）③ペンギンへの向きと見る向きの角 ≦ 30° ④見る向きの回る速さ ≦ 0.9 rad/s ⑤circle の 6 秒で見る向きの変わり ≦ 20° ⑥ゆらす で 0.4 秒ゆれる・calm はゆれない ⑦上の向きが見る向きに直交・長さ 1・`camera(state, out)` が out を返す ⑧**星の裏（−y の上に `placeChick`）でも ①〜④** |
| GL8 | 直す | 壊れた数に新しい項目（`sw` `swA` `swT` `pitch` `glideT` `glideNext`・`cam.alt` `back` `up` `pitch`）を足す。直す値は §4.2 の repair |
| GL9 | **作り直す** | 雪：数が変わらない・既定 1400・calm 560・上限 3000・**毎刻みのあと全部の粒がカメラ（ゆれなし）から `SNOW_LOCAL + 0.2` 以内**・`R_P ≦ r ≦ R_GLASS − 0.1`・中心へ降りる（はじめの 10 秒、止まっていない粒の、置き直しの跳びを除いた 1 刻みの r の変わりの平均が中心向き 0.1〜0.35 u/s。**決定** #58）・**ペンギンが 30 秒飛んでも、カメラから 5.7 以内の粒が 95% 以上**・ゆらす で止まっていた粒の 80% 以上が外へ舞う |
| GL10 | 直す（full・`flaky` の印は今のまま） | 雪 1400＋人 18＋灯り 78 で `step(1/60)` の中央 0.5 ms 以内・1 刻みの中央 0.25 ms 以内 |
| GL11 | 残す | 灯り・音（reach は u なので同じ） |
| GL12 | **作り直す** | `loadHelp`・**町の決まり**：村 6（`WORLD.villages`）・教会 1・大きな木 1・雪だるま 4・家 ≦ 48・街灯 24・小さな木 ≧ 60・道 3・広場 6・池 1・街灯を除くどの建物も道から `max(STREET_CLEAR_U, r + ROAD_GAP)` 以上（u）・広場の中心から `PLAZA_RAD_U + PLAZA_KEEP_U` 以上（街灯は `PLAZA_RAD_U + r` 以上）・どの 2 つも r の和＋0.05 以上・n 単位・f 接平面の単位・`vil` が −1〜5（村の物は自分の広場からいちばん近い）・lights と SCENE の並びが同じ |
| GL13 | 直す | 人 18・120 秒でいつも表面の上・自分の道から `P_SIDE_U ± 0.02`（u）・右側通行・建物と r＋0.05 以上・速さが範囲の中・ゆらす で 1 秒止まる・`personPos` が out を返す |
| **GL14** | **足す** | 泳ぎ：①go の間の `ph` の進みが wander の 1.2 倍以上 ②入力なし 120 秒で滑空が 3 回以上・1 回 1.5〜2.5 秒・go の間は 0 回 ③うねりで上る所（alt の増え方 > 0.03 u/s が 0.3 秒以上続く・hop の間を除く）では `pitch > 0`、下る所では `< 0` ④いつも `|pitch| ≦ PITCH_MAX` ⑤mode が変わっても alt がとびはねない（mode が変わってから 0.5 秒の 1 刻みの差 ≦ 0.02。hop の間と、floor で押し上げられている刻み〔`alt ≠ min(altBase + swim, ALT_MAX)`〕を除く。**決定** #58） |

### 8.2 GW（画面。担当 E。smoke は GW1・GW2、ほかは full。WebKit の smoke は GW1・GW2）

| 番号 | 扱い | 中身 |
|---|---|---|
| GW1 | 直す | 開く（v97 の確かめ）＋題名・h1 が「ペンギンの スノードーム」・canvas の aria-label が「ゆきの ほしの スノードームと ペンギン」 |
| GW2・GW3・GW5・GW8・GW9・GW10・GW12・GW13 | 残す | v97 のまま |
| GW4 | 直す | 音 `flap` → **`swim`**・題・確かめの文言の「ひよこ」→「ペンギン」 |
| GW6 | **作り直す** | 構図：4 つの大きさで `advance(5)`（7.3・20・41 秒も）のあと `__snow.project()`：**縦**は地平線の y ∈ [−0.05, 0.35]・ペンギンの y ∈ [0.0, 0.6]・**横**は地平線の y ∈ [−0.45, 0.15]・ペンギンの y ∈ [−0.2, 0.55]・どれもペンギンの x ∈ [−0.7, 0.7]・上の行の点が空の色（夜の紺〜オーロラの緑・雪山の白でもよいが、地面の雪の白〔明るさ 0.85 以上〕でない）・下の行の点が地面か物の色。**範囲は §3.10.5 の計算＋余り**（**決定** #36。12/17 に B が構図を直したら、E が同じコミットで直す） |
| GW7 | 直す | カードの説明に「ペンギン」「iPhone 15」・Best の行が無い・**v98 は しさくちゅう の札がある／v99 は無い** |
| GW11 | 直す | 描く回数 ≦ 16・三角形 ≦ 2 万を **6 つの村の上（`goto` で ±x・±y・±z）と 2 つの林の上（`goto (1,1,1)`・`(−1,−1,−1)`）** で `advance(1)` のあと測る・半透明 1・光 2・点光源 0・影なし・`movers === 18`・`chunks === 12`・`chunksVisible ≦ 6`・雪 ≦ 3000 で既定 1400・calm で雪 560・calm では ゆらしても `wobT` と `cam.shakeT` が 0 |

`tests/run.mjs` の GL・GW の題を「ペンギンの スノードーム …」に直す（E）。

### 8.3 MG（変異。**snowglobe の分だけ流す**。置換元が今のコードに 1 回だけあることを確かめる。担当 E、logic の置換元は A と合わせる）

| 扱い | 番号と中身（見つけるテスト） |
|---|---|
| 置換元の文字を直す | MG32（circle の間もカメラが前を追う。GL7 ⑤）・MG36（雪が外向き。GL9）・MG39（高さの上限。GL6）・MG40（`ARRIVE: 0.45,` → 0.05。GL4）・MG41（`ALT_CLEAR: 0.35,` → 0。GL6）・ほか MG9・MG10・MG12・MG18・MG19・MG21・MG26〜MG31・MG33〜MG35・MG37・MG38 は置換元が残るか E が確かめ、変わった物だけ直す。題の「ひよこ」は「ペンギン」に |
| 足す（**番号は MG42 から**。**決定** #34：MG41 は v97 でもう使っている） | **MG42** 滑空しない（`GLIDE_EVERY: Object.freeze([6, 11]),` → `[1e9, 1e9]`。GL14 ②）・**MG43** ひれのリズムが速さで変わらない（`STROKE_K: 0.9,` → `0,`。GL14 ①）・**MG44** 雪がカメラについてこない（§3.5 の置き直し ② の判定を消す。GL9）・**MG45** 区画を全部見せる（`updateChunks` の `visible` をいつも true。GW11 `chunksVisible`）・**MG46** カメラの高さに CAM_UP を足さない（`rc` の式から `up` を抜く。GL7 ①②） |

### 8.4 流すテスト（ONLY）

- A：`node tests/run.mjs smoke`（GL は Node で速い）→ `ONLY=GL1,GL2,GL3,GL4,GL5,GL6,GL7,GL8,GL9,GL11,GL12,GL13,GL14`。
- E：`ONLY=GW1,GW2,GW3,GW4,GW5,GW6,GW7,GW10,GW11`（Chromium）。
- 12/17 の試作の前（F）：CLAUDE.md §5 の 3 つ（Chromium smoke・full は GL と GW1・GW2・GW4・GW6・GW11 の ONLY、WebKit smoke〔`HEADED=1 BROWSER=webkit WORKERS=1 xvfb-run -a`〕）。
- 12/23 の公開の前（F）：CLAUDE.md §5 の 3 つ（全部）。変異は `node tests/mutants/mutate.mjs both` を snowglobe の分だけ（ロジックを作り直すので流す）。

---

## 9. 日程と版（ユーザー承認「おすすめで進めて」：12/17 を v98・12/23 を v99）

| 日 | 段 | 中身 | 関門 |
|---|---|---|---|
| 12/16 | 段 0 | この約束を第 3 版に → A・B・M・C・D 同時に始める。A は §3.6（村）と §3.10（カメラ）と GL3・GL7・GL12 を先に | GL3・GL7・GL12 合格 |
| **12/17** | 段 1・**試作 v98** | つなぐ・B が構図を合わせる（iPhone 15 縦横・15 Pro Max 縦横の写真 4 枚＋星の裏 1 枚を PM が見る）。関門 3 つ（§8.4）→ **ユーザーの承認 → 公開**（札「しさくちゅう」）→ 実機で［けいそく］の 1 行と感想（大きさ・カメラの近さ・ペンギンと地平線の位置・泳ぎ・酔い） | 写真で「地平線が丸い・ペンギンが見える・家が大きい・空にオーロラと月」 |
| 12/18〜19 | 段 2 | 感想で数値（§3.4・§3.10・§4.3）を直す（デバッグ `cam`・`scale` の値をこの約束へ）・A は GL 全部・GL14、E は GW・MG | GL 全部・GW 全部 |
| 12/20 | 段 3 | 第 2 段階の条件に当たれば §5.2 の 1 番目から・変異 MG | MG を全部見つける |
| 12/21 | 段 4 レビュー | 作り直しなので **6 観点**（技術・性能 Opus／UX・中毒性・品質・アクセシビリティ Sonnet。中毒性は 1・6・8・9・10 だけ） | — |
| 12/22 | 直し | 指摘を直す（W-03） | 指摘に当たるテスト |
| **12/23** | **仕上げ v99** | 札を外す。関門 3 つ（全部）→ 変異 MG → ユーザーの承認 → merge・fast-forward の push | 3 つとも合格 |
| 12/24〜25 | 予備 | 実機の確認（2 回開き直して版を見る） | — |

- 版を上げるのは F：`common/version.js` の `version`・`date` と `sw.js` の `CACHE_VERSION` を一緒に（日付は公開する日）。**12/17 は `v98`・12/23 は `v99`**（`v98a` は使わない。**決定** #33）。公開までに master が進んでいたら次の番号。
- 12/17 の試作に間に合わないときに外す順：ゆらす の 1 回転 → 屋根の雪 → 雪山 → オーロラ（月と空のグラデーションは残す）→ 林（小さな木を村の中だけに）。12/23 の期限は守る。
- 後回し（v99 より後の候補。今は作らない）：星に本物の海・湖（ペンギンが水の中を泳ぐ）／指で星を回す／人が家に入る／時間で夕方→夜／雪が積もる・足あと／全部ともったお祝い／音楽。

### 9.1 実機で確かめる項目（12/17・12/23）

1. ［けいそく］：60 秒平均 55fps 以上・45 未満の秒 2 回以下。
2. 縦・横で、地平線が丸く見え、空にオーロラ・三日月・雪山、ふちにガラスの うすい光。
3. ペンギンが泳いで見える（ひれ・うねり・ときどき滑空・曲がると傾く）。大きさと、地平線に対する位置は見やすいか（§3.10.5）。
4. 何もしないで 3 分見て飽きないか（村 → 林 → 次の村・灯り・鐘・人）。
5. 5 分見て酔わないか。
6. 地面のタップで そこへ泳いで行って くるっと回る。ドラッグや 2 本指では何も起きない。
7. ［ゆらす］：ぜんたいが ゆれて雪が舞い、ペンギンが 1 回転する・1 秒は押せない。
8. 星の裏側へ行ってもカメラが回り込み、絵が崩れない。
9. 10 分見て本体が熱くならないか・画面が暗くならないか。
10. 「視差効果を減らす」をオンで、ゆれ・回転が無く雪が少ない・オーロラが止まる。
11. ホーム画面のアプリを 2 回開き直して版の表示（`v98`／`v99`）。

---

## 10. 決定（計画書と第 2 版の約束との食い違いを、この約束で決めた所）

### 10.1 第 3 版の決定（計画書 docs/plans/snowglobe-bigplanet.md との食い違い）

| # | 所 | 計画書・第 2 版 | 約束（決定） | 理由 |
|---|---|---|---|---|
| 33 | §9 版の名前 | 見出しは「v98a → 12/17・v98 → 12/23」、§9.2 は「おすすめ：12/17 を v98・12/23 を v99」 | **12/17 は v98・12/23 は v99**（v98a は使わない） | ユーザーの承認「おすすめで進めて」。v98a → v98 は版が戻って見える |
| 34 | §8.3 足す MG の番号 | MG41〜MG45 | **MG42〜MG46** | MG41 は v97 で `ALT_CLEAR` の変異にもう使っている（tests/mutants/mutate.mjs） |
| 35 | §3.10・§4.3 横長の見る角 | 横長は render が 34° に（logic は 40°） | **横長も logic の `CAM_PITCH`（40°）のまま**。横長の構図は render の `LAND_SHIFT`（レンズのずらし。案 0）で合わせる | 34° は見上げる向きで、地平線が画面の下へ下がる（計算で NDC −0.35＝上から 67%）。計画書の目当て「横長の地平線は上から 25〜32%」と逆。また logic の `camera()` の出す物（render は position・up・lookAt だけ）を変えずに済む |
| 36 | §1.1 構図の表・§1 の絵・GW6 の範囲 | 縦：地平線 上から 40〜45%・ペンギン 45〜55%（地平線のすぐ下）／横：地平線 25〜32%・ペンギン 55〜65%／GW6 縦 地平線 [0.0, 0.45]・ペンギン [−0.35, 0.3]・横 地平線 [0.2, 0.7]・ペンギン [−0.5, 0.1] | 式（§3.10.3）から計算し直した値（§3.10.5）：**ペンギンは地平線より 9〜13° 上**。縦：地平線 NDC 0.06〜0.20・ペンギン 0.22〜0.37／横：地平線 −0.25〜−0.01・ペンギン 0.04〜0.30。GW6 の範囲はこれに余りを足した物（§8.2） | R_P 6 では地平線が水平より約 43° 下にあり、ペンギン（水平より約 34° 下）は地平線より上に見える。「地平線のすぐ下」には CAM_BACK ≦ 1.4 が要り、そのときペンギンが縦の横幅の 50〜70% になる。数は案のまま作り、12/17 の写真で PM・ユーザーが決める |
| 37 | §6.1 オーロラの高さ | 「カメラの上の向き uUp からの高さ 15〜50° の帯」 | **地平線から 10〜30°** の帯 | 縦の画面のいちばん上でも水平より約 8° 下しか見えない（見る角 40°・縦の視野角 77°・ずらし 0.20）。水平より上の帯は画面に入らない |
| 38 | §6.1 月の場所 | 「カメラの左上・カメラに付いていく（v97 と同じ）」 | 地平線から 22°・見る向きから左へ 12° の向き `uMoon`（§4.3 の式）。月の光もこの向きから | 縦の横の視野角は 40° しかない。v97 の「カメラの位置＋上 7・左 6」は画面の外になる |
| 39 | §6.1 空の球の置き場所 | 半径 32・FAR 45（中心は書いていない） | scene に直接（ゆれない）・中心は原点・塗る向きは `cameraPosition` からの向き | FAR 45 の理由（32＋8.8）と合う。ゆらしても空がゆれない |
| 40 | §4.2 足 | 「render は ひれの位相の 2 倍で ±0.1 rad だけ ふる」 | **足は動かさない** | §4.1 で足は体に結合（別の部品にしない）と決めてあり、render から動かせない |
| 41 | §4.1 ペンギンの形の原点・ひれ | 原点・付け根の場所なし／ひれ「0.04×0.16×0.07」／v97 の wingL は −X | 原点＝お腹のいちばん下・体の中心 (0, 0.11, 0)・ひれは 外向き 0.16×前後 0.07×厚み 0.04・付け根 (±0.11, 0.12, 0.06)・**flipL は +X（体の左）** | M が迷わないように。左右は §3.2 の基準の形（左＝+X）に合わせる |
| 42 | §4.2 pitch の式 | `clamp(atan(d(alt)/ds), −0.35, 0.35)` | `atan2(alt − altPrev, max(speed, 0.3)·STEP)` を `PITCH_TAU 0.15 s` でなめらかにして ±`PITCH_MAX` で切る。GL14 ③ は「上り・下りが 0.3 秒以上続く所」で見る | floor・hop の切れ目で 1 刻みだけ大きくはねるのを防ぐ。符号の確かめを遅れで割らない |
| 43 | §4.2 うねりの近づく時間・GL2 ⑤ | mode が変わる 0.6 s・滑空 0.5 s／GL2 ⑤ は「滑空中を除く」 | `SWIM_TAU 0.5 s` の 1 つ／GL2 ⑤ は「滑空中、または滑空が終わって 1 秒以内を含む 3 秒」を除く | 数を 1 つに。滑空のあと振幅が戻るまでの 3 秒も幅が 0.1 に届かないことがある |
| 44 | §2.4 村の道・候補の順・人の道 | 人の道は「村に入る 3 本の道から 1 本ずつ」／候補は「番号順に 8 つ」 | 広場を通る道は **2 本**（k1・k2）。人は j＝0・2 が k1、1 が k2。候補は 内外 → 側 → 腕 の順に番号 | 3 本の大円は各広場で 2 本ずつしか交わらない。番号の順を決めないと家が腕に片寄る |
| 45 | §2.3 置ける条件・PLAZA_KEEP_U・道からのはなれ | 「PLAZA_KEEP_U 0.75（広場のふちから）」・家の候補は道から STREET_CLEAR_U・教会は「家の候補 1 つを使う」 | 広場の中心から `PLAZA_RAD_U + PLAZA_KEEP_U`（1.30）以上（街灯は除く）。道からの はなれ o は種類ごとに `max(STREET_CLEAR_U, r + ROAD_GAP) + 0.02` | 教会（r 0.45）は家の候補の はなれ 0.54 だと道に近すぎて置けない |
| 46 | §5 雪の置き直し | 「カメラのまわりの球の上半分」・カメラの位置は「camera() と同じ式」 | カメラの位置は**ゆれを入れない**。置ける所に入らなければ 8 回作り直し、だめなら中心から R_GLASS − 0.2 へ写す | ガラスが近く（カメラの 1.2〜2 u 上）上半分の多くが入らない。ゆれで雪が動かない |
| 47 | §2.3 池の半径・WORLD | `POND_RAD_U 0.8`（render は ÷R_P） | `WORLD.pond = { n, rad（rad）, radU（u）}`・池は村 −y の広場から腕 0 と腕 1 の間へ 2.0 u | render の地面の uniform をそのまま使える。池の場所が計画書に式で無かった |
| 48 | §3.1 カメラのゆれ | v97 は位置だけゆらす | 位置と見る点を同じだけ動かす | 上の向きが見る向きに直交のまま（GL7 ⑦） |
| 49 | §4.2 state.v | v97 は 2 | 3 | state の形が変わった |
| 50 | §3.2 酔わない上限 | `CAM_TAU_FWD 1.0`・GL7 ④ 0.9 rad/s | A が GL7 ④ を満たすため `CAM_TAU_FWD` を 1.5 まで上げてよい（上げたら §3.4 に書く） | U ターンで 1.0 だと上限ぎりぎり（計算 約 0.9 rad/s） |
| 51 | §7 見える区画・三角形の見積もり | 見える区画 3〜5・三角形 最大 約 16,800 | 見える区画は **3〜6**（計算で確かめた）・三角形 **最大 約 19,800**。超えたときの減らし方の順を §5.1 に | 正十二面体の面の向きの間は 63°。地平線の角＋38° の中に最大 6 つ入る。光の輪（72 個）の三角形も足した |
| 52 | §8.3 planet の法線 | 「法線を球の向きに（平らな面の影をやめる）」 | v97 の `planet()` でもう球の向き。変えない（分割だけ 16 に） | 今のコードを読んで確かめた |
| 53 | §8.4 __snow.project() | 「`horizon`（ペンギンの前の地平線の点の NDC）を足す」 | `{ chick, horizon }` だけ（v97 の center・left・right・bottom は消す）。horizon はカメラの真正面の地平線の点（§4.7 の式） | 星まるごとの構図の確かめ（GW6 の旧版）が無くなった |
| 54 | §3.4・§3.10.4 CAM_TAU_FWD | 1.0（1.5 まで上げてよい） | **1.2** | 試作で 1.0 だと GL7 ④ が 0.97 rad/s（上限 0.9）。1.2 で 0.82 rad/s・ペンギンへの角 26.9°（上限 30°）。PM 決定「おすすめで進めて」 |
| 55 | §8.1 GL4 ③ | 目当てから 0.75 以内 | **1.25 以内** | かじ取りの式（v97 のまま）では circle の半径が `CIRCLE_R ＋ 要る回り方 ÷ (K_STEER·CIRC_K)` ≒ 0.77 以上で落ち着き、go から着くと 0.93（種 40 で最大 1.21）までふくらむ。数を変えずに上限をゆるめる。PM 決定「おすすめで進めて」 |
| 56 | §8.1 GL2 ⑤ | alt の幅 ≧ 0.1 | **alt − altBase（うねりそのもの）の幅 ≧ 0.1** | 村の上を回るとき altBase の下がりとうねりの上りが打ち消し合い、alt の幅が 0.058 まで下がる窓がある（種 30 で 3169 窓のうち 18）。カメラは altBase についていくので、画面で見えるうねりは alt − altBase（種 30 で最小 0.153）。PM 決定「おすすめで進めて」 |
| 57 | §3.6 の 6 置けた数 | 見込み（小さな木 約 80〜90） | 家 48・街灯 24・教会 1・大きな木 1・雪だるま 4・小さな木 94・計 172 | A が数えた。PM 決定「おすすめで進めて」 |
| 58 | §8.1 GL2・GL9・GL14 の測り方 | GL2 は 1/60・GL9「止まっていない粒の 10 秒の平均の r が減る」・GL14 ⑤ の範囲は書いていない | GL2 は dt 1/120（滑空の始まり・終わりで ひれが半分だけ進む刻みを避ける）・GL9 は置き直しの跳びを除いた 1 刻みの r の変わりの平均（置き直しはカメラの上半分なので平均の r は増える）・GL14 ⑤ は mode が変わってから 0.5 秒、hop と floor で押し上げられている刻みを除く（建物へ近づくとき floor の式で 1 刻み 0.03〜0.04 上がる所がある。実機で見た目を確かめる） | 試作で測った。PM 決定「おすすめで進めて」 |
| 59 | §4.3・§4.4 描画の実装での差（B） | 雪山は地平線から 7° までの稜線・雪は白・横長の `LAND_SHIFT` は B が決める・`CHUNK_PAD` 38° | **雪山の稜線の波は、約束どおりの 4 つの sin に加え、B の細かい揺れを足した形**（見た目の確かめは GW6・写真）。雪の粒は白。**`LAND_SHIFT` は 0 に決定**。**`CHUNK_PAD` は 38° のまま**（67° にすると三角形が 2 万を超える）。区画の外の動く小物・飾りも、区画ごとに隠す | 写真（fin-*）で構図が目当ての範囲に入った。高い物（教会・大きな木）が地平線の近くで急に出る・消えることがあるので、実機で確かめる（SG-03） |
| 60 | §8.3 変異 MG18・MG30・MG38・MG39 | MG18 は pointercancel の行だけ消す・MG30 は q を正規化しない・MG39 は `ALT_MAX 1.30 → 3.00` | **MG18 は pointercancel と lostpointercapture の 2 行を一緒に消す**（片方では同じ動きになる）。**MG30 は `const rr = R_P + c.alt;` → `const rr = R_P;`**（q の正規化は 10 分でずれが 1e-11 で GL3 の 1e-9 に届かず、同じ動きの変異になる）。**MG39 は `ALT_MAX 1.30 → 1.00`**。MG38 はテスト側（GW4 の時計止め）を直した | E が現物で確かめた。同じ動きの変異は検出できないので、検出できる形に変える |
| 61 | §4.6 ヘルプ「あかり」 | 「きょうかいの かねも なるよ。」 | **約束どおり**（`index.html` を約束に合わせる） | 約束が正（W-09） |
| 62 | §3.5 雪の置き直し（#46 を変える）・§4.2 repair・§8.1 GL8・GL9 | 置き直す所は「カメラの水平面より上」 | **カメラの見る向きの半球（`(p − camP)·v ≧ 0`）で、カメラから 4.5〜`SNOW_LOCAL`（5.5）の殻の一様な点**。置ける所（星の外・ガラスの内）に入らなければ 8 回作り直し、だめならカメラから水平の前（横へ ±0.6 rad）へ 4.5 の点。それでも入らなければ中心からの半径を [R_P＋0.02, R_GLASS−0.2] に切る。create は前のまま。**repair は `cam.back` を 1.2〜5・`cam.up` を 0.5〜3・`cam.pitch` を 10〜70° に切る**（logic.js 内の数 `CAM_BACK_LIM`・`CAM_UP_LIM`・`CAM_PITCH_LIM`。CONST には入れない）。GL9 に「wander 中の 10〜30 秒で、縦長の視野（横の視野角 40°・393×852）に入る粒が 100 以上（種 7・11・23）」「置き直した粒は見る向きの半球で、カメラから 4.5〜5.5」を足す。GL8 に cam の ±1e6 を切る確かめを足す | 上半分に置くと、見る向き（40° 下）の視野に雪がほとんど入らなかった（縦長で 0〜11 粒）。前の殻なら 139 粒以上（技術レビュー 1） |
| 63 | §5.1 三角形を減らす（GW11 が 2 万を超えた） | 減らす順：①`CAP_SEG` 14→10 ②小さな木 60→40 ③星の分割 16→14 ④`CHUNK_PAD` 38→30° | **①②③を入れた。④は入れない**（地平線の出入りが悪くなる）。小さな木は幹と雪の帽子を底なしにして 60→40 三角形、星は 5,780→4,500 三角形。結果：GW11 の最大 18,446（余裕 約 7.7%。決定 #51 の「約 19,800」は「約 18,500」、見積もり表の小さな木 90×60・星 5,780 は 90×40・4,500） | ペンギンの頭の斑点（+32）で GW11 が 20,065 になり、Chromium full が不合格になった |
| 64 | 雪の数 | 既定 2000・calm 800 | **既定 1400・calm 560**（上限 3000 は変えない） | ユーザー「雪の数を三割減らして」（2026-12-16）。GL9 の「縦長の視野に入る粒」の下限は 100 → 70（実測の最小 96〔種 23〕の約 7 割） |

### 10.2 第 2 版の決定（v97。第 3 版でもそのまま有効。※ は第 3 版で置きかわった）

| # | 所 | 決定（要点） |
|---|---|---|
| 1・2 | 基準の形・回る向き | 上 +Y・前 +Z・左 +X。`yawRate > 0` は左へ回る |
| 3 | かじ取りの角 | 左が正（`e = atan2((f×d)·u, f·d)`） |
| 4 | 高さ | lift・`ALT_TAU 0.6`・floor の式（※ `bob` は `swim` に） |
| 5 | 教会・大きな木の高さ | 0.9 |
| 6 | 灯りの近さ | 表面の距離 < reach（教会 0.8・家 0.6・街灯 0.5・木 0.6・雪だるま 0.5） |
| 7 | タップの吸い付き | 物の `r + TAP_SNAP(0.15)` の中で いちばん近い物 |
| 8 | 置ける条件 | 道から `max(…, r+0.20)`・物どうし r の和＋0.05・街灯を先に（※ 単位は u・広場は #45） |
| 9 | 池・SCENE の並び・id | ※ 池は #47。並び（教会→木→雪だるま→家→街灯→小さな木）は同じ |
| 10 | 右側通行 | `side = −sign(v)·P_SIDE`（※ `P_SIDE_U / R_P`） |
| 11 | 教会の出来事 | `kane` だけ（`light` は出さない） |
| 12 | ゆらす | `HOP_A 0.25`・`HOP_T 0.6`・ゆれの軸はカメラから星の中心への向き |
| 13 | 公開する物 | `placeChick` を足して 11 個 |
| 14 | goal の形 | `goal {x,y,z,k,t}` |
| 15 | camera() | `camera(state, out?)` |
| 16 | FAR | ※ 35 → 45 |
| 17 | 視野角 | ※ §4.3 の作り直し（縦：横 40°・横：48°） |
| 18 | 区画 | ※ 1 つ → 12 区画 |
| 19 | input.js の担当 | C（第 3 版では触らない） |
| 20 | Enter | ボタン・リンク・入力欄にいるときは つぎへ を呼ばない |
| 21 | __snow.project() | ※ #53 |
| 22 | GW4 | 目当てが pick の点から 0.1 以内、または吸い付いた物の点 |
| 23 | CLAUDE.md | ※ 第 3 版は PM が 17 行目（snowglobe の説明）だけ直す |
| 24 | 前へ進む角 | `go` だけ `ds/R_P`、ほかは `ds/(R_P+alt)` |
| 25 | 始めの recent | `[木, 教会, −1, −1]` |
| 26 | GL4 の時間 | 表面の距離 ÷ V_GO ＋ 5 秒 |
| 27 | ALT_CLEAR | 0.35 |
| 28 | 池の置き方 | ※ #47 |
| 29 | 番号送り | ※ #44（候補の順） |
| 30 | 置けた数 | ※ A が数えて §3.6 の 6 に書く |
| 31 | カメラの上の向き | ※ §3.10.3 の式（はじめから見る向きに直交） |
| 32 | create・placeChick の alt | `altBase = ALT_CRUISE`・`alt` は §3.3.2 の式（floor 込み） |
