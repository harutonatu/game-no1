# ひよこの スノードーム「ちいさな ほし」（本物の 3D。フォルダ名 snowglobe）— 部品どうしの約束（契約書）第 2 版

作成 2026-12-15（PM・Opus）。状態：**約束（第 2 版・数値は案）**。第 1 版（v96）を、計画書 [docs/plans/snowglobe-planet.md](plans/snowglobe-planet.md)（作り直し「ちいさな ほし」）の決まった内容で書き直した（W-09）。第 1 版の土台の計画書は [docs/plans/snowglobe.md](plans/snowglobe.md)。

担当（A ロジック・B 描画・M 部品の形・C 入力／つなぎ／画面・D 効果音とメニュー・E テスト・F 版上げと git）が、**この 1 枚だけ読んで並列に作れる**ように、関数名・引数・戻り値・state と events の形・DOM の id・公開 API・効果音・保存キー・定数を表にしてある。

- **数値はすべて「案」**。試作（12/19 の v97）で触って直し、直したらこの文書も同じコミットで直す（W-09）。
- **計画書とこの文書が食い違ったら、この文書が正**。食い違いをこの文書で決めた所には「**決定**」と書き、§10 に一覧にした。
- どの担当も、**この約束とちがう・迷う所があれば、直さずに止まって報告する**。

---

## 0. ユーザーの言葉と決定（そのまま引用）

### 0.1 第 1 版（v96）までの言葉

- 「クリスマスですね。スノードームの中をふわふわと飛び回るスマホゲームを作りたいです。今のゆびあそびの仕組みで動かすことは可能か？」
- 「眺めて楽しむ、というのがいいですね。箱庭チックなのがいいです。傾きを検出するのではなくコントローラー的なのを用意してほしい」
- 選択：飛ぶのは「ひよこ」（ゆびあそびの ひよこ）・期限は「クリスマス（12/25）まで」
- 「ひよこの後ろの少し上からの目線で見えるようにしたい」
- 「疑似３Dってどんな感じだろう。本物の３ｄがいいかな。アイフォーン１５以降で快適に動作する、という条件としましょう」
- 「描画処理を軽くするための取り組みは、段階的にしてください。まずは１～３までの取り組みにしましょう」
- 「画面のサイズもiPhone15以降でお願いします」
- 実装の承認：「おすすめで」（2026-12-15）

### 0.2 第 2 版（作り直し「ちいさな ほし」）の言葉

- v96 を実機で見て：「雰囲気いい。すごくいい」
- 作り直しの依頼：「ひよこの操作はあんまりしたくないんだよね。丸いスノードームって言っても台があるとかじゃなくって、ほんと地球なんだよね。地球を、ちっちゃな星をスノードーム、そこをなんかこうひよこがパタパタパタとふわふわと飛んでいる感じで、地面には街があるわけ。教会とかお家とか人も歩いててほしいな、街灯もあったりとかして、でそこを上下にこうゆらゆら揺れて飛んでいる、そんな感じがいいんだよ。」
- 操作の度合い：「ときどき行き先を指す」（ひよこは自動で飛び、星のどこかをタップすると そこへ飛んでいく）
- 追加：「あと、揺らすは残して」
- 計画書 §10 の問いへの答え（**どちらも おすすめ**）：
  1. ひよこの大きさと星の見え方：**①星がまるごと見える**（ひよこは指先くらい。形を 1.6 倍にして見やすく）
  2. 時間（空の明るさ）：**①ずっと夜**（クリスマスの夜）
- 日程：**12/19 と 12/23 の 2 回**（おすすめ）＝ 12/19 に v97（札「しさくちゅう」つきの試作）・12/23 に v98（札を外した仕上げ）。期限「12/23 までに v97 を公開」は 12/19 で満たす。

### 0.3 決めてあること

**v96 から引き継ぐ（変えない）**：目的・点数・勝ち負けなし（眺めて楽しむ箱庭）／ひよこ／本物の 3D（three.js 0.185.1・vendor はそのまま）／傾きセンサーは使わない（`DeviceMotion` を読まない）／iPhone 15 以降が条件・画面の必須サイズは iPhone 15（393×852・852×393）と 15 Plus／Pro Max（430×932・932×430）／広告・課金・急かす仕掛けなし／ゲームの中身は保存しない（保存は `snowglobe.help` だけ）／WebGL が使えないときの案内（§6.2）／軽量化は第 1 段階のまま（§5.1）／名前「ひよこの スノードーム」／メニューに Best の行を出さない（`noBest`）／絵はコードだけ（外部の 3D モデル・画像を使わない）。

**v96 から外す**：スティック・［ふわっ］ボタン・キーボードの移動（↑↓←→・WASD・スペース）／ドームの台／平らな雪の地面／ガラスの中のカメラ／ガラスに当たる（bump・光の輪）・地面に降りる（land）。

**PM で決めたこと（ユーザーに聞いていない。試作で変えられる）**：カメラは 1 つで切り替えなし／ドラッグは使わない（カメラも回さない）／［ゆらす］の待ちは v96 と同じ 1 秒／Enter で「つぎの ばしょへ」／灯りは 30 秒残る／人は 8 人。

### 0.4 v96 → v97 で変わる所・消える所（まとめ）

| ファイル | 消える | 変わる | 増える |
|---|---|---|---|
| `logic.js` | `ground`・`curve`・`item`（手置きの SCENE）・`camPitch`・`camTarget`・`radialFit`・`fitCam`・`flapSnow`・`capSpeed`・`stepChick`・`state.hit`・`state.flapCool`・出来事 `flap` `bump` `land`・入力 `sx` `sy` `flap` | `CONST`（§3.4）・`SCENE`（§3.6 の決まりで作る）・`create`・`camera`（上の向きが増える）・`respawn`／`stepSnow`／`shakeSnow`（中心向き）・`stepLights`（近さ＝表面の距離・`kane`）・`stepCam`・`repair`・`step`（入力 `tap` `tx` `ty` `tz` `shake` `next`） | `WORLD`・`buildWorld`・`stepFly`・`stepPeople`・`pickPoi`・`setGoal`・`raySphere`・`personPos`・`placeChick`・クォータニオンの小道具・出来事 `go` `kane` |
| `render.js` | `LOOK_SHIFT`・`BOTTOM_HI`・`SHIFT_*`・`applyShift`・`updateShift`・`FALLBACK_SCENE`・`quadrantOf`（四方 4 区画）・ガラスの `uHit*`・地面との境目の光 | `FAR` 12→35・`NEAR` 0.05→0.1・`pickModels`（`M.planet` を確かめる）・ガラスを `FrontSide` に・月の光がカメラに付いていく・物の置き方（`basis`）・ひよこ 1.6 倍・`stats()` | `world`（Group）・`pick`・`project`・`buildMovers`／`updateMovers`・`pushCap`・タップの目印 |
| `models.js` | `ground()`（台も） | `house(i)`（6 色・0.8 倍）・`tree()`（0.5 倍）・`lamp()`／`snowman()`（0.75 倍）・`sky(n)`（全方向） | `planet(opts)`・`church()`・`fir()`・`person(i)` |
| `input.js` | スティック一式・ふわっ一式・矢印／WASD／スペース | `attach` の引数 | タップ（`onTap`）・Enter（`onNext`） |
| `main.js`・`index.html` | `#stickZone` `#stickBase` `#stickKnob` `#flapBtn`・`stickX/Y`・`flapPending`・`onStick`・`onFlap`・音 `bump` `land` | `inp`・`handleEvents`・`bench`・`goto`・`#shakeBtn`（右下 64px）・あそびかた | `tapPending`・`nextPending`・デバッグ `tap` `cam`・窓口 `pick` `project` `tap` |
| `common/sfx.js` | `bump`・`land` | `GAP_SNOW` | `kane` |
| ルート `index.html` | ART の台 | snowglobe の `desc`・ART | — |
| `sw.js` | — | `CACHE_VERSION` だけ（**ファイルは増えないので `APP_FILES` は変えない**） | — |

---

## 1. 遊びの核と絵

眺めて楽しむ箱庭。**ちいさな ほし**（雪の球）の上に町があり、ひよこが**自動で**パタパタ・ゆらゆら飛びまわる。近づくと窓・街灯・教会に灯りがともり、鐘・鈴が鳴り、雪だるまが ぼうしを上げる。人が道を歩く。星をタップすると、ひよこはそこへ飛んでいく。［ゆらす］でスノードームぜんたいが ゆれて雪が舞う。目的・点数・勝ち負けはない。失敗が無い。ゲームの中身は保存しない。**ずっと夜**（クリスマスの夜。時間で空は変わらない）。

縦の画面（iPhone 15）：

```
┌──────────────────────┐
│ ← メニュー  ひよこの スノードーム  ？ ♪ │
│   ・  夜空の星   ・        ・    │
│      ╭─── ガラスの球（ふちが光る）───╮  │
│    ・  ❄   ❄    ❄   ❄  ・   │  ← 雪は 星の中心へ向かって降る
│   ╭──────────────╮       │
│   │ 🐤 ←ひよこ（パタパタ・ゆらゆら）│       │  ← ひよこは画面の上から 35〜50%
│   │ ⛪ 🏠 🎄 🏠  人 人 💡  │       │  ← 星の中心は 50〜65%
│   │  🏠  ⛄  🏠   💡  🏠   │       │
│   ╰──────────────╯       │  ← 星の下のふちは 75〜85%
│      ╰──────────────────╯     │
│                     [ゆらす] │  ← 右下に 1 つだけ（直径 64px）
└──────────────────────┘
```

- 星（半径 `R_P = 2.0`）が**まるごと丸く**見える。表面に道（3 本の大円）・広場（交差点 6）・教会・家・もみの木・街灯・雪だるま・小さな もみの木・こおった池・歩く人。
- 星のまわりを**ガラスの球**（半径 `R_GLASS = 4.0`）が包む。**台は無い**。ガラスの外は夜空と遠い星。
- **操作しなくても飽きない**目当て：2 分で 4 か所以上に寄り道・同じ所へ続けて行かない（直前 4 か所は選ばない）・寄り道の間はゆるく曲がる・着くと 3〜5 秒くるっと回る・教会は選ばれやすい（重み 2 倍）・ひよこは止まらない（いつも 0.3 u/s 以上）・上下の ゆらゆらは いつも。

## 2. 方式：three.js を固定版で入れる（v96 のまま）

- 版：**three 0.185.1**（MIT）。`games/snowglobe/vendor/three.module.min.js`・`three.core.min.js`・`LICENSE`。**書き換えない**。`package.json`・`node_modules` は入れない。
- 読み方：相対 import（`import * as THREE from './vendor/three.module.min.js'`）。importmap は使わない。WebGL2 が前提。
- 形は外部のモデルを使わず、球・円錐・円柱・箱・押し出しを組み立てる（ローポリのおもちゃ風。頂点の色で塗る＝テクスチャ無し）。

---

## 3. ロジック（logic.js。DOM・three.js・時計に触れない純ロジック。担当 A）

### 3.1 固定の刻みと決定性（v96 のまま）

- `STEP = 1/120` 秒。`step(state, input, dt)` は `dt` を `[0, 0.1]` に切って `state.acc` にため、`STEP` ごとに回す（**決定的**。dt の分け方で結果が変わらない）。`dt` が数でない・負・無限なら 0。
- 乱数は種つき乱数（mulberry32。`state.rng`）だけ。`Math.random` は使わない。
- 時間で近づく量は**指数で厳密に**：`x ← xT + (x − xT)·e^(−STEP/τ)`。
- **毎刻み new しない**（配列・物を作らない。作り置きを書きかえる）。`step` が返す events の配列と出来事の物だけは v96 と同じく作ってよい。

### 3.2 座標・ひよこの持ち方・符号（**決定**：向きの正負）

- 座標（単位 u）：**星の中心が原点**。y が上（はじめの画面の上の方）。三平方の右手系（three.js と同じ）。
- **表面の距離** `sd(a, b) = R_P · acos(clamp(â·b̂, −1, 1))`（2 つの向きの間の角 × 星の半径）。この文書で「表面の距離」と書いたら、いつもこれ（高さは見ない）。
- ひよこの向きと場所を**クォータニオン** `chick.q`（`Float64Array(4)`＝`[x, y, z, w]`。星の中心まわりの回転）1 つで持つ。基準の形は **上＝+Y・前＝+Z・左＝+X（右＝−X）**。
  - 上 `u = rotate(q, +Y)`・前 `f = rotate(q, +Z)`・右 `r = f × u = rotate(q, −X)`。
  - 足もとの世界の位置 `(x, y, z) = (R_P + alt)·u`。
  - **前へ進む**：`ds = speed·STEP`、`q ← q ⊗ axisAngle(+X, ds/ρ)`（体の**左**の軸 +X まわりに正の角。上が前の方へ倒れる＝前へ進む）。ρ は **`mode === 'go'` のときだけ `R_P`**（表面での速さが V_GO のとおり）、**ほか（wander・circle）は高さ込みの `R_P + alt`**（**決定** #24：全部の mode を `R_P` にすると表面での速さが上がり、circle の半径が 0.6 を超え〔GL4③〕、circle の間のカメラの F の変わりが 20° を超えた〔GL7④〕）。
  - **向きを変える**：`q ← q ⊗ axisAngle(+Y, yawRate·STEP)`。**`yawRate > 0` は左へ回る**（前が左の方へ）。v96 と同じく「右へ回ると減る」。
  - 毎刻みの終わりに `q` を正規化（長さ 1）。緯度経度は使わない（極の特異点が無い）。
  - 毎刻み、`chick.x,y,z`・`ux,uy,uz`・`fx,fy,fz` を q と alt から書き出す（render・カメラ・テストが読む）。
- 体の傾き `chick.tiltT = clamp(−yawRate / TURN_MAX, −1, 1)`（v96 と同じ。正＝右へ傾く。見た目だけ）。
- はね：`chick.ph`（はねの位相 rad）が `2π·WING_HZ` で進む（`calm` は `WING_HZ_CALM`、`hopT > 0` の間は 2 倍）。`[0, 2π)` に折り返す。render は `ph` だけ見て はねを上下させる（ずっとパタパタ）。

### 3.3 飛び方（`stepFly`）

#### 3.3.1 3 つの状態（`state.mode`）

| mode | 何をする | 終わり |
|---|---|---|
| `'wander'` | 寄り道の目当て（`goal`＝SCENE の灯りのある物 1 つ）へ `V_CRUISE` で向かう。向きに ゆるい さまよい を足す | 目当てに着く（表面の距離 < `ARRIVE`）→ `'circle'`（`goal.t = CIRCLE_T_POI` の間の乱数＝3〜5 秒） |
| `'go'` | タップした点へ `V_GO` で向かう（さまよい なし） | 着く → `'circle'`（`goal.t = CIRCLE_T_TAP = 6` 秒） |
| `'circle'` | 目当ての点のまわりを表面の半径 `CIRCLE_R` で**左回り**（上から見て反時計回り。**決定**）に回る（速さ `V_CIRCLE`）。`goal.t` が減る | `goal.t ≤ 0` → `'wander'`（`pickPoi` で次の目当て） |

- **かじ取り**（3 つとも同じ式）：目当ての点の向き `g`（単位）を接平面へ写した `d = normalize(g − (g·u)u)`。前 `f` から `d` への**左が正**の角 `e = atan2((f × d)·u, f·d)`（**決定**：計画書の「右が正」は `yawRate` の向きと合わないので左を正にした）。目当ての回る速さ `ψT = clamp(K_STEER·e, −TURN_MAX, TURN_MAX)`、`yawRate` は `ψT` へ `TURN_TAU` で近づける。
  - `'wander'` だけ `ψT += WANDER_A·(sin(0.31t + wph1) + 0.6·sin(0.73t + wph2))`（`wph1`・`wph2` は `create` で種から。足したあと `TURN_MAX` で切る）。
  - `'circle'`：目当てに向かう向き `g` の代わりに、目当ての点のまわりの接線（左回り）＋半径のずれの補正 `CIRC_K·(距離 − CIRCLE_R)`（目当ての方へ）を足した向きへ かじを取る。
- **速さ**：`speed` が目当て `vT` へ `V_TAU` で近づく。`vT` は mode の速さ（`V_CRUISE`・`V_GO`・`V_CIRCLE`）。`'wander'`・`'go'` で目当てまでの表面の距離が `SLOW_D = 0.8` を切ったら `vT = max(V_CIRCLE, 距離/SLOW_D · v)`。**回れる半径（V_CIRCLE ÷ TURN_MAX ＝ 0.346）≦ ARRIVE（0.35）**を数で保証する（つかまらない回りが無い。GL4 ⑨）。
- **寄り道の選び方**（`pickPoi`。`'wander'` に入るとき）：SCENE の `light: true` の物から、`recent`（直前 `POI_RECENT = 4` 個）を除き、重み `w = exp(−角距離 / POI_FALL)`（角距離は rad。近い所ほど選ばれやすい）、教会は ×`CHURCH_W = 2`。種つき乱数で 1 つ。選んだ物の番号を `recent` に入れる（古いものから押し出す）。
- **タップ**：`input.tap === true` のとき `input.tx, ty, tz`（星の表面の点。**ゆれを除いた logic の座標**。向きだけ使う）を受け取る。どれかが数でない・長さが `1e-6` 未満なら**無視**。
  - **吸い付き**（**決定**）：灯りのある物のうち、タップの向きとの表面の距離が `r + TAP_SNAP`（`TAP_SNAP = 0.15`）より小さい物があれば、いちばん近い物の点（`n·R_P`）を目当てにし `goal.k` にその番号、`recent` にも入れる。なければタップの点（`R_P·単位`）で `goal.k = −1`。
  - `mode = 'go'` にして出来事 `go`。`'go'`・`'circle'` の途中でも上書きする。ひよこの真下（表面の距離 < `ARRIVE`）なら、出来事 `go` を出したうえで すぐ `'circle'`（`goal.t = CIRCLE_T_TAP`）。
- **つぎへ**（`input.next === true`。キーボードの Enter）：今の目当てを終えて `pickPoi` で次を選び `'wander'` にする。出来事は出さない。
- **はじめ**（`create`）：ひよこは**教会の上空**（`u` ＝ 教会の向き n・前 `f` ＝ 大きな もみの木の方へ向く接線）、`alt = altBase = ALT_CRUISE`・`speed = V_CRUISE`。`alt` は §3.3.2 の式（floor 込み。教会の上では 1.1）で出す。`mode = 'wander'`・`goal` ＝ 大きな もみの木・`recent = [木, 教会, −1, −1]`（**決定** #25：木も入れないと、木を回ったあとの次にまた木を選べる＝GL2③ を割る）。

#### 3.3.2 高さ（**決定**：計画書の「近くの物の高さ＋ALT_CLEAR、ALT_TAU 1.2」だと、ゆらゆら（下へ 0.17）と遅れで物の高さ＋0.2 を割り、GL6 を満たせない。式を次に決める）

SCENE の物 k ごとに、ひよこの足もとの向きとの表面の距離 `d_k`、`ramp(d; a, b)` ＝ d ≦ a で 1・d ≧ b で 0・間は smoothstep。

```
lift   = max_k (h_k + ALT_CLEAR) · ramp(d_k; r_k, r_k + ALT_NEAR)        // 先回りして上がる目当て
altT   = clamp(max(ALT_CRUISE, lift), ALT_MIN, ALT_MAX)
altBase → altT へ ALT_TAU で近づく（指数で厳密に）
bob    = BOB_A1·sin(2π t / BOB_T1) + BOB_A2·sin(2π t / BOB_T2 + 1.3)     // パタパタの小さな上下＋ゆらゆらの大きな上下
hop    = hopT > 0 ? HOP_A · sin(π · (1 − hopT / HOP_T)) : 0               // ゆらす の ちょっと跳ねる
floor  = max(ALT_MIN, max_k (h_k + ALT_FLOOR) · ramp(d_k; r_k + 0.10, r_k + 0.40))
alt    = clamp(altBase + bob + hop, floor, ALT_MAX)                        // 物の上では必ず h + 0.2 より上・ガラスに頭が当たらない
```

- `floor` も位置の連続な関数なので、alt はとびはねない。上限：頭のてっぺん ＝ `R_P + alt + 0.32·CHICK_SCALE` ＝ 2.0 + 1.30 + 0.51 ＝ 3.81 ≦ 3.85（ガラス 4.0 − 0.15）。
- **いちばん高い物（教会・大きな もみの木）は h = 0.9**（**決定**：計画書は 1.0。1.0 だと物の上で `floor` 1.2 と `ALT_MAX` 1.3 の間が 0.1 しかなく、GL2 ⑤ のゆらゆらの幅が出ない）。

### 3.4 数値（`SnowLogic.CONST`。凍らせる。**案**）

| 名前 | 値（案） | 意味 |
|---|---|---|
| `STEP`・`DT_MAX` | 1/120・0.1 | v96 のまま |
| `R_P` | 2.0 | 星（雪の地面）の半径 |
| `R_GLASS` | 4.0 | ガラスの球（見た目） |
| `SNOW_R_OUT` | 3.92 | 雪が入れる外側の半径 |
| `CHICK_SCALE`・`CHICK_H` | 1.6・0.32 | ひよこの形の倍率（render）・元の高さ（頭のてっぺん＝足もと＋0.32×1.6） |
| `ALT_CRUISE` | 0.80 | ふつうの高さ |
| `ALT_MIN`・`ALT_MAX` | 0.45・1.30 | 高さの下限・上限 |
| `ALT_CLEAR`・`ALT_NEAR` | **0.35**・0.6 | 物の高さ＋これ を目当てに／物のふち（r）からこの表面の距離で上がり始める |
| `ALT_FLOOR` | 0.20 | 物の上（ふち＋0.10 の中）では必ず h＋これ より上 |
| `ALT_TAU` | **0.6** s | 高さが目当てへ近づく時間（**決定**：計画書 1.2） |
| `BOB_A1`・`BOB_T1` | 0.05・0.9 s | パタパタの小さな上下 |
| `BOB_A2`・`BOB_T2` | 0.12・4.5 s | ゆらゆらの大きな上下 |
| `WING_HZ`・`WING_HZ_CALM` | 5・3 /s | はばたき |
| `V_CRUISE`・`V_GO`・`V_CIRCLE` | 0.55・0.90・0.45 u/s | 速さ |
| `V_TAU`・`SLOW_D` | 0.6 s・0.8 | 速さの変わり方・目当ての手前で落とし始める表面の距離 |
| `TURN_MAX`・`TURN_TAU`・`K_STEER` | 1.3 rad/s・0.35 s・2.5 | 回る速さ |
| `WANDER_A` | 0.22 rad/s | さまよいの強さ |
| `CIRC_K` | 2.0 /u | circle の半径のずれの補正 |
| `ARRIVE`・`CIRCLE_R` | 0.35・0.45 | 着いた・回る半径（表面の距離） |
| `CIRCLE_T_TAP`・`CIRCLE_T_POI` | 6 s・[3, 5] s | 回る長さ |
| `POI_RECENT`・`CHURCH_W`・`POI_FALL` | 4・2・0.9 rad | 寄り道の選び方 |
| `TAP_SNAP` | 0.15 | タップの吸い付き（物の r ＋これ） |
| `LIGHT_HOLD` | **30** s | 灯りが残る長さ（v96 は 10） |
| `LIGHT_FADE`・`SOUND_COOL` | 1.5 s・3 s | v96 のまま |
| `SHAKE_COOL` | **0.95** s | ゆらす の間の最短（入力側の実時間の待ち `SHAKE_LOCK` 1.0 秒より短くして、logic が先に断らない。試作で 0.6 に直すかもしれない） |
| `SHAKE_SNOW_UP`・`SHAKE_SNOW_SIDE` | [1.0, 2.0]・0.8 | ゆらす：雪を外向きに・横に（u/s） |
| `HOP_A`・`HOP_T` | 0.25・0.6 s | ゆらす：ひよこが跳ねる高さ・長さ（はねも 2 倍速） |
| `P_STOP` | 1.0 s | ゆらす：人が立ち止まって見上げる長さ |
| `WOB_A`・`WOB_HZ`・`WOB_T` | 0.05 rad・2.2 /s・0.9 s | ゆらす：スノードームぜんたいの ゆれ（`calm` は無し） |
| `CAM_DIST`・`CAM_BETA`・`LOOK_K` | 8.5・35°（rad で持つ）・0.6 | カメラ（§3.10） |
| `CAM_TAU_UP`・`CAM_TAU_FWD` | 0.6・1.2 s | カメラの遅れ |
| `CAM_SHAKE_T`・`CAM_SHAKE_A` | 0.4 s・0.10 | ゆらす：カメラのゆれ（`calm` は無し） |
| `N_SNOW`・`N_SNOW_CALM`・`N_SNOW_MAX` | 2000・800・3000 | v96 のまま |
| `SNOW_FALL`・`SNOW_SWAY`・`K_SNOW`・`SNOW_REST` | [0.12, 0.30]・0.05・1.2・[3, 6] | v96 のまま |
| `SNOW_RESPAWN` | [3.3, 3.9] | 降り直す粒を置く半径 |
| `N_FIB`・`STREET_CLEAR`・`ROAD_GAP`・`PLAZA_CLEAR`・`ITEM_GAP` | 64・0.26 rad・0.20・0.40 rad・0.05 | 町の配置（§3.6） |
| `LAMP_OFF`・`MAX_HOUSES` | 0.14 rad・14 | 街灯・家の数の上限 |
| `STREET_W`・`PLAZA_RAD`・`POND_RAD` | 0.07・0.16・0.18 rad | 道の帯の幅（±）・広場・池（models へ渡す） |
| `N_PEOPLE`・`P_SPEED`・`P_SIDE`・`P_STEP_HZ`・`P_BOB` | 8・[0.10, 0.16] u/s・0.05 rad・1.8 歩/s・0.012 | 歩く人（§3.7） |
| `HELP_KEY` | `'snowglobe.help'` | 保存キー |

**消す（v96 の CONST）**：`R_DOME` `R_IN` `R_CHICK` `A_FWD` `BACK` `K` `B_NET` `HOVER_*` `FLAP_*` `VMAX` `GROUND_*` `SNAP` `TOP_EPS` `BOUNCE` `BUMP_MIN` `HIT_*` `DEAD` `CURVE_POW` `SIT_TILT` `SNOW_TOP` `FLAP_SNOW_*` `SHAKE_CHICK` `CAM_D` `CAM_PITCH*` `LOOK_UP` `CAM_H0` `CAM_H1` `CAM_TAU_YAW` `CAM_TAU_POS` `R_CAM` `CAM_MIN` `CAM_MAX` `CAM_GROUND` `START` `CEIL_*`。

### 3.5 雪（星の中心へ向かって降る）

- 数・配列・上限は v96 のまま：`snow = { n, pos: Float32Array(3n), vel: Float32Array(3n), rest: Float32Array(n) }`。既定 2000・`calm` 800・上限 3000（`create` とデバッグの `snow(n)` が切る）。render は `pos` をそのまま GPU へ渡す。
- 粒はいつも殻 `R_P ≦ r ≦ SNOW_R_OUT` の中。`create` で殻の中にばらまく。
- 目当ての速さ ＝ `−S_FALL[i]·(位置の単位ベクトル)`（**中心向き**）＋横の ゆれ `SNOW_SWAY`（接平面の向き）。`K_SNOW` で近づける（v96 の形）。
- 表面に着いたら止まる（`r = R_P + 0.01`・速さ 0・`rest[i] = SNOW_REST` の間の乱数）。`rest` が尽きたら `respawn`：ばらばらの向き・半径 `SNOW_RESPAWN` の間に置き直して降り直す。
- 外側：`r > SNOW_R_OUT` なら殻へ戻し、外向きの速さを消す。
- **ゆらす**（`shakeSnow`）：全部の粒に外向き（中心から）`SHAKE_SNOW_UP` の間の乱数・横（接平面）±`SHAKE_SNOW_SIDE`。止まっていた粒は `rest = 0` にして少し浮かせる。
- 建物の中へ入る雪は気にしない。v96 の `flapSnow` は消す。

### 3.6 町（`WORLD`・`SCENE`。`buildWorld()` が決まった手順で作り、深く凍らせる。緯度経度は使わない）

1. **道**＝3 本の大円。`streets[k] = { n, e1, e2 }`（どれも `[x, y, z]`）：
   - 道 0：n `(1,0,0)`・e1 `(0,1,0)`・e2 `(0,0,1)`
   - 道 1：n `(0,0,1)`・e1 `(1,0,0)`・e2 `(0,1,0)`
   - 道 2：n `(0,1,0)`・e1 `(0,0,1)`・e2 `(1,0,0)`
   - 道の上の角 a の点 ＝ `cos a·e1 + sin a·e2`（`e1 × e2 = n`）。点 p の道 k からの角 ＝ `asin(|p·n_k|)`。
2. **広場**（交差点）＝ `±x・±y・±z` の 6 つ（`plazas`）。
3. **街灯**（先に置く）：道ごとに 4 本、a ＝ 45°・135°・225°・315° の点を、道から `LAMP_OFF` だけ横へ（4 本で右・左を交互：a ＝ 45° が +n 側）。点 ＝ `normalize(cos(±LAMP_OFF)·p + sin(±LAMP_OFF)·n)`。→ 12 本。
4. **区画の候補**＝フィボナッチ球の `N_FIB = 64` 点：`y_i = 1 − 2(i+0.5)/N`・`r_i = √(1−y_i²)`・`θ_i = i·π(3−√5)`・`p_i = (cos θ_i·r_i, y_i, sin θ_i·r_i)`。
5. 候補に**置ける条件**（種類ごと。**決定**：計画書は道から 0.26 rad だけ。教会・大きな木は r が大きく、道の人に近づきすぎるので r で決める）：
   - どの道からも角 ≧ `max(STREET_CLEAR, (r + ROAD_GAP)/R_P)`
   - どの広場からも角 ≧ `PLAZA_CLEAR`
   - もう置いた物（街灯を含む）のどれとも、表面の距離 ≧ `r_a + r_b + ITEM_GAP`（**決定**：計画書に無い。街灯と家の重なりを防ぐ）
6. **種類の割り当て**（この順。置けない候補は飛ばす）：
   - **教会**：`(0.30, 0.95, 0.10)` にいちばん近い候補
   - **大きな もみの木**：`(−0.30, 0.95, −0.10)` にいちばん近い候補
   - **雪だるま 2**：`(0.7, 0, 0.7)`・`(−0.7, 0, −0.7)` にいちばん近い候補
   - **こおった池**（**決定**：置き場所の決まりが計画書に無い）：`normalize(0.7, 0.3, −0.7)` にいちばん近い候補を 1 つ使う（そこには建物を置かない）。`pond = { n, rad: POND_RAD }`
   - 残りの候補を番号順に「家・家・小さな もみの木」をくり返す。**家は `MAX_HOUSES` まで**、あふれたら小さな もみの木。
   - 置けた数は A が数えて、試作の後この文書に書く（見込み：家 14 前後・小さな もみの木 数本）。
7. **向き**：建物の前 f ＝「いちばん近い道の上の点」の方への接線の単位ベクトル。上は n。

`WORLD = { R_P, streets: [3], plazas: [[x,y,z] ×6], pond: { n:[x,y,z], rad }, items: SCENE, people0: [N_PEOPLE] }`（`SnowLogic.WORLD`。`WORLD.items === SCENE`）。

**SCENE の 1 つ**（並び：教会・大きな木・雪だるま 0・1・家 0…・街灯 0〜11・小さな木 0…。**決定**：並びを決めた）：

```js
{ id, kind: 'church'|'tree'|'snowman'|'house'|'lamp'|'fir', v, nx, ny, nz, fx, fy, fz, r, h, ayUp, reach, k, light }
```

| 種類 | id | 数 | r | h（形の高さの上限。M はこれを超えない） | ayUp（render の印の高さ） | reach（表面の距離） | k（音の高さ） | light | 反応 | 音 |
|---|---|---|---|---|---|---|---|---|---|---|
| 教会 | `church` | 1 | 0.45 | **0.9**（塔の十字まで） | 0.55 | 0.8 | 0 | true | 窓 4 つと鐘が光る・鐘が少しゆれる | `kane` |
| 大きな もみの木 | `tree` | 1 | 0.40 | **0.9** | 0.88（星） | 0.6 | 0 | true | 星が光る・飾りが下から順に | `suzu` |
| 雪だるま | `snowman0`・`snowman1` | 2 | 0.22 | 0.55 | 0.42 | 0.5 | 0 | true | ぼうしを ちょっと持ち上げる（0.6 秒） | `snowman` |
| 家 | `house0`… | 14 まで | 0.32 | 0.80 | 0.40 | 0.6 | 家の番号 % 5 | true | 窓 3 つに灯り・前の光の輪 | `light(k)` |
| 街灯 | `lamp0`〜`lamp11` | 12 | 0.08 | 0.75 | 0.70（電球） | 0.5 | 街灯の番号 % 5 | true | 電球・足もとの光の輪 | `light(k)` |
| 小さな もみの木 | `fir0`… | 残り | 0.25 | 0.70 | 0 | 0 | 0 | false | なし（景色だけ） | なし |

- `v`＝形の番号（家は家の番号＝models の `house(v)`、ほかは 0）。`n` は単位・`f` は接平面の単位。
- **reach は表面の距離**（**決定**：計画書は「物の点 n·(R_P+ayUp) とひよこの点の 3D の距離 < reach」。§3.3.2 の決まりで ひよこは物の上で高く飛ぶので、3D の距離だと家・教会の灯りがほとんど つかない。高さを見ない表面の距離にし、値を小さくした：教会 1.0→0.8・家 0.8→0.6・街灯 0.7→0.5・木 0.8→0.6・雪だるま 0.7→0.5）。
- 灯りのある物は 30 前後（教会 1・家 14・街灯 12・木 1・雪だるま 2）。

### 3.7 歩く人（`stepPeople`）

- `N_PEOPLE = 8`。人 i は道 `s = i % 3` を歩く。はじめの角 `a = i·2π/8 + 0.4`、角の速さ `v = ±(P_SPEED[0] + (P_SPEED[1] − P_SPEED[0])·frac(i·0.618)) / R_P`（rad/s。i が偶数で +、奇数で −）。
- 横のずれ `side = −sign(v)·P_SIDE`（**決定**：右側通行の向き。v > 0 で進む人の右は −n なので −）。場所 ＝ `R_P·normalize(cos(side)·p(a) + sin(side)·n)`。
- 毎刻み `a += v·STEP`（`stopT > 0` の間は止まって `stopT` を減らす）。`ph`（歩きの位相 rad）は歩いている間 `2π·(P_STEP_HZ/2)` で進み `[0, 2π)` に折り返す。render：足 2 本を ±0.5·sin(ph)、上下 `P_BOB·|sin(ph)|`、`stopT > 0` の間は顔を上げる。
- ゆらす で全員 `stopT = P_STOP`。
- **建物にぶつからない**のは置き場所の決まりで保証（§3.6 の 5）。交差点で人どうしが重なっても気にしない。
- 状態：`people: [{ s, a, v, side, ph, stopT }]`（`create` で作る。毎刻みは数だけ書きかえる）。`WORLD.people0` は始めの値（凍らせる）。
- `personPos(state, i, out) → out`：`out = { x, y, z, fx, fy, fz, ux, uy, uz, ph, stop }`（足もとは星の表面。前は歩く向きの接線、上は表面の向き。`stop` は `stopT > 0`）。out は作り置き（render が渡す）。

### 3.8 ひよこが近づくと灯りがつく（`stepLights`。v96 の仕組み）

- 物 k ごとに、ひよこの足もとの向きと物の n の**表面の距離** `< reach_k` なら：`lights[k].t = LIGHT_HOLD`。入った瞬間（`t < LIGHT_HOLD` かつ `cool ≤ 0`）だけ出来事を出し `cool = SOUND_COOL`：
  - 教会 → `kane {id}`（**教会は `light` を出さない**。**決定**）・木 → `suzu {id}`・雪だるま → `snowman {id}`・家／街灯 → `light {id, kind, k}`
- 外なら `t` を減らす（0 で消える。render は `min(1, t / LIGHT_FADE)` で うすく）。`light: false`（小さな木）は何もしない（`t` は 0 のまま）。
- `lights: [{ id, t, cool }]`（SCENE と同じ順・同じ数）。

### 3.9 ゆらす（`input.shake === true` かつ `state.shakeT ≤ 0`）

`shakeT = SHAKE_COOL`・`calm` でなければ `cam.shakeT = CAM_SHAKE_T`・`wobT = WOB_T`・`chick.hopT = HOP_T`・全員の `stopT = P_STOP`・`shakeSnow`・出来事 `shake`。`calm` では `cam.shakeT` と `wobT` は 0 のまま（雪・跳ねる・人は同じ）。

ぜんたいのゆれ（render）：角 ＝ `WOB_A·(wobT/WOB_T)·sin(2π·WOB_HZ·(WOB_T − wobT))`、軸 ＝ **カメラから星の中心への向き**（画面の奥向き。スノードームを左右に揺らして見える。**決定**：計画書に軸が無い）、星の中心まわりに `world` を回す。

### 3.10 カメラ（`camera()`・`stepCam`。Node でテストできる）

- `cam = { Ux, Uy, Uz, Fx, Fy, Fz, shakeT, d, beta }`。`d = CAM_DIST`・`beta = CAM_BETA` で始まる（デバッグの `cam` だけが変える。測るためだけ）。
- 毎刻み：`U` を ひよこの `u` へ `CAM_TAU_UP` で、`F` を ひよこの `f` へ `CAM_TAU_FWD` で近づける（足して正規化＝nlerp）。**`mode === 'circle'` の間は F を近づけない**。そのあと `F ← normalize(F − (F·U)U)`（長さが 1e-6 未満なら ひよこの f を使う）。
- 位置 ＝ `d·(cos β·U − sin β·F)`。見る点 ＝ `LOOK_K·(ひよこの足もとの位置)`。上の向き ＝ `sin β·U + cos β·F`。
- ゆれ（`shakeT > 0` かつ `calm` でない）：位置に `a·(sin 53t, sin(41t+1), sin(47t+2))`、`a = CAM_SHAKE_A·min(1, shakeT/CAM_SHAKE_T)`。
- `camera(state, out) → out`：`out = { x, y, z, tx, ty, tz, ux, uy, uz }`。**out を渡せば作り置きを書きかえる**（省くと新しく作る）。render は `camera.position.set`・`camera.up.set`・`lookAt` だけ。
- カメラはいつも星とガラスの外（中心から `d ± 0.2`）。v96 のガラスの内側・地面の上の決まりは全部いらない。

### 3.11 純ロジックの道具

| 関数 | 中身 |
|---|---|
| `raySphere(ox, oy, oz, dx, dy, dz, R) → t` | 原点が中心・半径 R の球と、点 o から向き d（単位でなくてよい。d の長さを 1 とした距離で返す）の線の**近い方**の交点までの距離。外れ・交点が後ろ・どれかが数でない・d の長さ 0・o が球の中 なら **−1**。接するときは その 1 点 |
| `personPos(state, i, out) → out` | §3.7 |
| `placeChick(state, x, y, z) → bool` | ひよこを向き (x,y,z) の上空（`alt = altBase = ALT_CRUISE`）へ置く。前は今の前を新しい接平面へ写したもの（だめなら任意の接線）。カメラの U・F も合わせる。`mode = 'wander'`・`pickPoi`。数でない・長さ 0 なら false で何もしない（デバッグの `goto` 用。**決定**：計画書に関数が無かった） |

---

## 4. 部品と約束

### 4.1 ファイルと担当（**決定**：input.js は C。計画書 §4.4 の見出しの「I」は §7.1 の割り当て〔C〕に合わせた）

| ファイル | 中身 | 担当（モデル） |
|---|---|---|
| `games/snowglobe/logic.js` | `window.SnowLogic`（§3）。ふつうの script＋末尾で `module.exports` | A（Opus） |
| `games/snowglobe/render.js` | ES module。`window.SnowRender`・`snowrender` の知らせ（§4.3） | B（Opus） |
| `games/snowglobe/models.js` | ES module。部品の形（§4.4） | M（Sonnet） |
| `games/snowglobe/input.js` | `window.SnowInput`（§4.5） | C（Sonnet） |
| `games/snowglobe/main.js`・`index.html` | つなぎ・DOM（§4.6・§4.7） | C（Sonnet） |
| `common/sfx.js`（snowglobe の分だけ）・ルート `index.html`（snowglobe の行と ART だけ） | §4.8・§4.9 | D（Sonnet） |
| `tests/cases/snowglobe-logic.mjs` | GL（§8） | A（Opus） |
| `tests/cases/snowglobe-ui.mjs`・`tests/mutants/mutate.mjs`（snowglobe の行）・`tests/run.mjs`（GW の題の 1 行）・`tests/README.md`・`tests/design.md` | GW・MG（§8） | E（Sonnet） |
| `common/version.js`・`sw.js` の `CACHE_VERSION` | 版上げ（§9） | F（Haiku。書いた命令のほかの道具〔会話を作る・メッセージを送る・予定を作るなど〕は使わない） |
| `docs/snowglobe-contract.md`・`docs/handoff.md` | 約束・引き継ぎ | PM（Opus）。**CLAUDE.md は触らない**（本数は 15 本のまま） |

`vendor/` と `sw.js` の `APP_FILES` は変えない。読み込みの順（index.html）は v96 のまま：`<title>` の直後に `../../common/debug.js`、最後に `common/sfx.js`・`logic.js`・`input.js`・`main.js`（ふつうの script）・`render.js`（`type="module"`）。

### 4.2 SnowLogic（A）

```js
SnowLogic.CONST / SnowLogic.WORLD / SnowLogic.SCENE      // 凍らせる（WORLD.items === SCENE）
SnowLogic.create(seed, { calm, snow }) → state           // snow は雪の数（省くと 2000・calm 800。0〜3000 に切る）
SnowLogic.step(state, input, dt) → events[]
  // input = { tap, tx, ty, tz, shake, next }
  //   tap・shake・next は「押された」1 回だけ true（=== true のときだけ効く）。tx,ty,tz は星の表面の点（logic の座標）
  //   v96 の sx・sy・flap は読まない（来ても無視）
SnowLogic.camera(state, out?) → { x, y, z, tx, ty, tz, ux, uy, uz }
SnowLogic.raySphere(ox, oy, oz, dx, dy, dz, R) → t       // 外れ −1
SnowLogic.personPos(state, i, out) → out
SnowLogic.placeChick(state, x, y, z) → bool
SnowLogic.loadHelp(raw) → bool                             // "1" だけ true（v96 のまま）
SnowLogic.setSnowCount(state, n) → n                       // v96 のまま（0〜3000 に切って雪の配列を作り直す）
```

公開する物は**この 11 個だけ**（`Object.freeze`）。`curve`・`ground` は消す。

**state**（数はどれも有限。`step` のあとも必ず有限）：

```js
{ v: 2, t, acc, rng, calm,
  mode,                                   // 'wander' | 'go' | 'circle'
  goal: { x, y, z, k, t },                // 目当ての点（星の表面・R_P）・SCENE の番号（物でない点は −1）・circle の残り秒
  recent,                                 // Int16Array(POI_RECENT)。空きは −1
  wph1, wph2,                             // さまよいの位相（種から）
  chick: { q, alt, altBase, speed, yawRate, ph, tiltT, hopT,
           x, y, z, ux, uy, uz, fx, fy, fz },   // q = Float64Array(4) [x,y,z,w]
  cam: { Ux, Uy, Uz, Fx, Fy, Fz, shakeT, d, beta },
  snow: { n, pos, vel, rest },            // Float32Array(3n)・Float32Array(3n)・Float32Array(n)
  lights: [{ id, t, cool }],              // SCENE と同じ順
  people: [{ s, a, v, side, ph, stopT }], // N_PEOPLE 人
  shakeT, wobT }
```

（**決定**：計画書は `goal.id`。数で持つ `goal.k`〔SCENE の番号〕にした。文字を毎刻み作らないため。v96 の `hit`・`flapCool`・`chick.yaw/vx/vy/vz/flapT/landed/sitT`・`cam.x/y/z/yaw` は消す。）

**repair**（step のはじめ）：`q` に数でない物がある・長さが 0.5 未満 → ひよこを始めの形に戻す／`alt`・`altBase`・`speed`・`yawRate` が数でない → `ALT_CRUISE`・`ALT_CRUISE`・`V_CRUISE`・0／`mode` が 3 つのどれでもない → `'wander'` にして `pickPoi`／cam の数が壊れた → ひよこの u・f に合わせる／`t`・`acc`・`rng` は v96 のまま。

**step の順**：①押された瞬間の操作（tap → next → shake の順。刻みの数によらず 1 回）②刻みごとに `stepFly` → `stepLights` → `stepPeople` → `stepCam` → `stepSnow` → 時間の減る数（`shakeT`・`wobT`・`chick.hopT`・`goal.t`〔circle の間〕）→ `t += STEP`。

**events**（`{ type, ... }`）：

| type | 形 | いつ |
|---|---|---|
| `go` | `{ type:'go', x, y, z, k }` | タップを受け付けたとき（目当ての点・番号） |
| `light` | `{ type:'light', id, kind, k }` | 家・街灯に入った瞬間（kind は `'house'`・`'lamp'`） |
| `kane` | `{ type:'kane', id }` | 教会に入った瞬間 |
| `suzu` | `{ type:'suzu', id }` | 大きな もみの木 |
| `snowman` | `{ type:'snowman', id }` | 雪だるま |
| `shake` | `{ type:'shake' }` | ゆらす が効いたとき |

**反応の表**（どれも責めない・急かさない）：

| きっかけ | 反応 | 音 |
|---|---|---|
| 星をタップ | ひよこがそこへ向かう（速め）・目当てに小さな輪（`'go'` の間だけ・着いたら 2 秒で うすく）・着くと 6 秒 くるっと回る | `flap`（ぱたっ） |
| 家に近づく | 窓に灯り（0.3 秒で明るく）＋家の前の光の輪。離れても 30 秒ついて 1.5 秒で消える | `light(k)` |
| 街灯に近づく | 電球がともり、足もとに光の輪 | `light(k)` |
| 教会に近づく | 窓 4 つと鐘が光り、鐘が少しゆれる（1.5 秒） | `kane` |
| 大きな もみの木 | 星が光り、飾りが下から順に光る | `suzu` |
| 雪だるま | ぼうしを ちょっと持ち上げる（0.6 秒） | `snowman` |
| ゆらす | ぜんたいが ゆれる・雪が外へ舞い上がり 8〜12 秒で降りる・ひよこが跳ねる・人が 1 秒見上げる・カメラが 0.4 秒ゆれる | `shake` |

灯りの「消えている」色は真っ暗にしない（窓は うすい だいだい・明るさ 0.15）。

### 4.3 SnowRender（B）

```js
SnowRender.ok / SnowRender.ready / SnowRender.reason      // v96 のまま（読み込み時の判定）
const r = SnowRender.create(canvas, { calm });            // 作れないときは throw（main が案内を出す）
r.resize(cssW, cssH)                                      // ピクセル比は端末のまま（第 1 段階）
r.frame(state, events, dt)                                // 毎コマ
r.pick(clientX, clientY) → { x, y, z } | null             // 画面の点 → 星の表面の点（logic の座標）。空・ガラスは null
r.project(x, y, z) → { x, y }                             // logic の座標 → NDC（world のゆれ込み。作り置きを返してよい）
r.stats() → { calls, triangles, points, transparent, lights, pointLights, shadow, dpr, drawMs, snow, geometries, textures, chunks, glows, movers }
r.setDpr(n) / r.dispose()                                 // v96 のまま
// 返す物：{ resize, frame, pick, project, stats, setDpr, dispose, renderer, scene, camera }
```

- 読み込み（`init`）：`pickModels` は `typeof c.chick === 'function' && typeof c.planet === 'function'` で確かめる。だめなら `announce(false, 'models')`。logic（`window.SnowLogic`）が無いときは `create` で throw（`FALLBACK_SCENE` は消す）。
- 定数：`R_GLASS = 4.0`・`NEAR = 0.1`・`FAR = 35`（**決定**：計画書は 30。夜空の星〔中心から 20〜24〕がカメラ〔8.5〕の反対側で 32.5 まで離れるため）・`SKY = 0x0b1533`（ずっと夜）。
- **視野角**（**決定**：計画書は縦長の式＋横長 50°。**PM 決定 2026-12-15**：下限 58° をやめ、横長で星を大きく）：`vfov = 2·atan(max(tPort, tLand, tBot))`。`tPort = tan(asin(R_P / d)) / (PORT_FILL·aspect)`（縦長：`PORT_FILL = 0.88`＝星の幅が横幅の約 88%。**PM 決定 2026-12-15**：レビューで縦長の星が小さい〔幅 約 70%・上の半分が空〕。縦長だけ絵を NDC で `PORT_SHIFT = 0.12` 上へずらす〔投影行列のレンズのずらし。見る向きは logic のまま〕）・`tLand = tan(asin(R_P / d)) / LAND_FILL`（`LAND_FILL = 0.57`：横長で星の直径が canvas の高さの約 57%）・`tBot = tanB / BOTTOM_FIT`（`BOTTOM_FIT = 0.91`。tanB は ふつうの高さ `ALT_CRUISE` のときの「星の中心 − R_P×(カメラの上)」の見る向きからの下向きの tan。星そのものが切れない）。d は logic のカメラの距離 `state.cam.d`（ゆれ込みの位置の長さは使わない）・aspect は canvas の 幅÷高さ。iPhone 15 縦で 約 62°（ひよこ y 0.39〜0.46・星の中心 −0.13〜−0.19・星の下の端 −0.55〜−0.61）、横長は 約 46°（星の直径は canvas の高さの約 56%・画面の高さの約 50%）。家の下のふちは横長で少し切れてよい。
- **`world`**（`THREE.Group`）：星・景色・灯り・動く小物・ひよこ・影と光の輪・雪・ガラスを入れる。ゆらす で §3.9 の角だけ回す（`calm` は無し）。夜空の星と光は `scene` に直接。
- **動かない景色は 1 つにまとめる**（**決定**：計画書の「6 区画・星の裏を描かない」はやめる。カメラが遠く、星の裏の建物も地平線の上に見えるので、区画で省ける物がほとんど無い。まとめて 1 回で描く方が描く回数が減る）。星の表面（`M.planet`）・家・教会・木・小さな木・街灯・雪だるまの体を、`basis(n, f)`（上＝n・前＝f の回転）と位置 `n·R_P` で置いて頂点の色ごと結合。`stats().chunks === 1`。
- **灯り**：窓・電球・飾り・教会の窓・鐘の光は `InstancedMesh` 1 つ（形 `IcosahedronGeometry(1, 0)`）。木の星は v96 のまま InstancedMesh。明るさ ＝ `min(1, t/LIGHT_FADE)`、つくとき 0.3 秒で明るく、消えている色は明るさ 0.15。
- **動く小物**：人 8・雪だるまの ぼうし 2・教会の鐘 1 を **1 つの形**にまとめ、毎コマ頂点（位置と法線）を書きかえる（`DynamicDrawUsage`・1 回で描く）。`buildMovers()`・`updateMovers(state, dt)`。人は `logic.personPos`、ぼうしは `snowman` の出来事で 0.6 秒、鐘は `kane` で 1.5 秒ゆれる。`stats().movers === 8`（人の数）。
- **ひよこ**：体＋はね 2（3 回）。位置・向きは `chick.x..`・`u`・`f`・`tiltT` から。大きさ `CHICK_SCALE`。はねは `chick.ph` で ±0.55 rad。
- **丸い影・光の輪・タップの目印**：1 つの形（頂点の色を書きかえ）。`pushCap(B, n, rad, color, lift)`＝円の頂点を球の表面（`R_P + lift`）へ写す。ひよこの影は高いほど小さく。
- **雪**：`bindSnow`・`updateSnow` は v96 のまま。粒の大きさ 0.04 → **0.038**（PM 決定 2026-12-15。0.07・0.05 は縦長で多く大きく見え、ゆらした直後に星・人・灯りが隠れた）・見た目の上限 `SNOW_MAX_PX` 9 → **5** CSS px。夜空の星の点は 2.2 CSS px × ピクセル比（resize・setDpr で直す）。
- **夜空の星**：`M.sky(220)`（全方向・半径 20〜24）を `Points` で。
- **ガラス**：`ShaderMaterial` 1 つ・**`FrontSide`**（外から見る）・`transparent`・`depthWrite: false`・最後に描く。ふちほど白い（フレネル）＋光の筋 2 本は**画面に固定**（見る向きの法線で）。`uHit*` と地面との境目の光は消す。
- **光 2 つ**：`HemisphereLight`（v96 のまま）＋ `DirectionalLight`（月）。月は**カメラの左上から**（毎コマ、カメラの位置＋カメラの上・左へずらした所に置き、星の中心を照らす）。
- **pick**：canvas の位置 → NDC → カメラからの線 → `world` の逆の行列で logic の座標へ → `logic.raySphere(…, R_P + 0.02)` → 当たれば `R_P` の表面の点。SCENE の各物の球（中心 `n·(R_P + h/2)`・半径 `max(r, h/2)`）にも線を当て、地面より手前で当たったら その物の足もと `n·R_P` を返す（**PM 決定 2026-12-15**：建物をタップしても行ける）。出来事 `go` を受けたら目印を出す（ひよこの真下で すぐ circle になっても見える）。
- **frame**：`logic.camera(state, 作り置き)` → `camera.position.set`・`camera.up.set(ux, uy, uz)`・`lookAt(tx, ty, tz)`。
- 消す：`LOOK_SHIFT`・`BOTTOM_HI`・`SHIFT_*`・`fit()` のずらし・`applyShift`・`updateShift`・`FALLBACK_SCENE`・`quadrantOf`・平らな `pushDisc`・`updateGlass` の当たりの輪・ぼうしの Mesh。
- 残す：`announce`・`probeWebGL2`・`init`・`Bucket`・`asArrays`・`addGeo`・`setDpr`・`dispose`・`makeDotTexture`・`snowrender` の知らせ（`detail = { ok, reason }`）。

### 4.4 SnowModels（M。three.js の `BufferGeometry` を返す。position・normal・color の 3 つ・index なし・頂点の色で塗る）

| 関数 | 扱い | 返す物・中身 |
|---|---|---|
| `part`・`merge(list)`・`prism` | 残す | v96 のまま |
| `chick()` | 残す | `{ body, wingL, wingR }`（足もと原点・前 +z・高さ 0.32。大きさは render が 1.6 倍。部品の表は v96 の約束 §4.3 のまま） |
| `house(i)` | 直す | geometry。色の組 6（屋根：赤・青・緑・こげ茶・むらさき・こい赤／壁：クリーム・うすもも・うす水色。`i % 6`）・v96 の 0.8 倍・**高さ 0.80 以下**・`userData.windows = [{x,y,z,size}]`（今のまま） |
| `church()` | 足す | `{ body, windows:[{x,y,z,size}] ×4, bell:{ x, y, z, r, geo } }`。本体（箱 0.5×0.45×0.7）・三角屋根・塔（箱＋円錐 8 面）・十字・丸窓。**高さ 0.9（塔の十字まで）**（**決定**：計画書 1.0）。約 500 三角形。`bell.geo` は付け根が原点の鐘（約 40 三角形。動く小物へ入る） |
| `tree()` | 直す | `{ body, ornaments:[{x,y,z}], star:{x,y,z} }`。v96 の **0.5 倍**（高さ 0.9。**決定**：計画書 0.55 倍＝1.0） |
| `fir()` | 足す | geometry。小さな もみの木（円錐 2 段・6 面＋幹）・高さ 0.70・約 60 三角形 |
| `star()` | 残す | v96 のまま |
| `lamp()` | 直す | `{ body, bulb:{x,y,z} }`。0.75 倍（高さ 0.75） |
| `snowman()` | 直す | `{ body, hat }`。0.75 倍（高さ 0.55）・球の分割 12×9 → 10×7。`hat` は付け根が原点 |
| `person(i)` | 足す | `{ body, legL, legR, legPivotL:{x,y,z}, legPivotR:{x,y,z} }`。コート（円錐 8 面。`i % 4` で赤・青・緑・からし色）・頭（球 8×6）・ぼうし・マフラー・足 2 本（箱）。高さ 0.28・約 110 三角形・足もと原点・前 +z |
| `planet({ R, streets, width, plazas, plazaRad, pond })` | 足す | geometry。`IcosahedronGeometry(R, 10)`（2420 三角形）を非 index に。頂点の色：雪／道の帯（`streets` は道の法線 `[[x,y,z] ×3]`、帯は道から ±`width` rad。踏み固めた雪の少し灰色）／広場（`plazas` の向きから `plazaRad` rad。石の色）／池（`pond = { n:[x,y,z], rad }`。うすい水色） |
| `sky(n)` | 直す | `Float32Array(3n)`。全方向（球の上に一様）・半径 20〜24 |
| `ground()` | **消す** | 台（木の台座・金のおび）も |

render は `planet({ R: WORLD.R_P, streets: WORLD.streets.map(s => s.n), width: CONST.STREET_W, plazas: WORLD.plazas, plazaRad: CONST.PLAZA_RAD, pond: WORLD.pond })` と呼ぶ。

### 4.5 SnowInput（C）

```js
const detach = SnowInput.attach({ canvas, shakeBtn }, {
  onTap(clientX, clientY),   // タップ 1 回（画面の座標）
  onShake(), onHelp(), onNext()
});
SnowInput.state() → { taps, pointers, lastTap: { x, y } }   // テスト用（taps＝受け付けたタップの数・pointers＝いま触れている指の数）
```

| 部品 | ふるまい |
|---|---|
| canvas のタップ | `pointerdown` から `pointerup` まで、動き `TAP_SLOP = 12` px 未満・時間 `TAP_MS = 600` ms 未満・指が 1 本だけ（2 本目が来たら取り消し）。`pointercancel`・画面が隠れる・窓の外へ出る は取り消し。**ドラッグは何もしない**（カメラも回さない） |
| `#shakeBtn` | v96 の `doShake`・`SHAKE_LOCK = 1.0`・`cooling`・`aria-disabled`・`click`（`detail === 0` のキーボード／読み上げの押し）をそのまま残す |
| キーボード | **X**＝ゆらす・**？**＝あそびかた・**Enter**＝つぎの ばしょへ（`onNext`）。矢印・WASD・スペースは何もしない。入力欄（input・textarea・select）にいるときは全部無視、ボタン・リンクにいるときの Enter はそのボタン・リンクのもの（`onNext` を呼ばない。**決定**：計画書に無い） |

- ダブルタップ拡大・長押しの抑止は v96 のまま（canvas と［ゆらす］に `touch-action: none`・`user-select: none`・`-webkit-touch-callout: none`）。
- 消す：`stickMove`・`stickRelease`・`KNOB_MAX`・`RETURN_SEC`・`KEY_RAMP`・`curve`・`FLAP_REPEAT`・`doFlap`・`flapRelease`・`emit`・`approach`。

### 4.6 DOM（C。`games/snowglobe/index.html`）

- `#topBar`：`#backBtn`（`<a href="../../">← メニュー</a>`・44px 以上）・`h1`「ひよこの スノードーム」・`[data-cmd="help"]`（？・aria-label「あそびかた」）・`#soundBtn`（♪・aria-label「こうかおん」・`aria-pressed`）。**v96 のまま**。
- `#stage` > `canvas#dome`（画面いっぱい・`touch-action: none`・aria-label「ちいさな ほしの スノードームと ひよこ」）・`#pad` > `#shakeBtn` だけ。
- **`#shakeBtn`**：**右下・直径 64px の丸**・雪の絵＋字「ゆらす」・aria-label「ゆらす」。下・右から 16px＋安全域（`env(safe-area-inset-*)`）。縦も横も右下。
- 消す：`#stickZone`・`#stickBase`・`#stickKnob`・`#flapBtn` とその CSS。
- `#helpOverlay.overlay` > `.card[role=dialog]` > `h2#helpTitle`「あそびかた」・`dl.howto`・`[data-cmd="help-ok"]`「はじめる」（v96 のまま。はじめての時だけ出す・？で いつでも開く・開いている間は物理を止める）。
- `dl.howto`（字 14px 以上・ひらがな）：
  - **ひよこ**：ひよこは じぶんで ふわふわ とんでいくよ。みているだけでも いいよ。
  - **タップ**：ほしの すきな ところを タップすると、そこへ とんでいくよ。
  - **あかり**：ひよこが ちかづくと、まどや がいとうに あかりが ともるよ。きょうかいの かねも なるよ。
  - **ゆらす**：［ゆらす］を おすと、スノードームが ゆれて ゆきが まうよ。
  - （小さく）キーボードなら X で ゆらす・Enter で つぎの ばしょへ。
- `#noGlCard`：v96 のまま（`role=dialog`・「この きかいでは うごかないみたい。iPhone 15 いじょうで あそんでね」・`#noGlBack`［メニューへ もどる］）。
- `<title>`・h1 は「ひよこの スノードーム」のまま。

### 4.7 main.js（C）

- 入力：`inp = { tap:false, tx:0, ty:0, tz:0, shake:false, next:false }`（作り置き）。`tapPending`（点 x,y,z を持つ）・`shakePending`・`nextPending`。`consumeInput()` で 1 コマだけ true にして消す。
- `onTap(cx, cy)`：止まっている（あそびかた・案内）なら無視。`renderer.pick(cx, cy)` が当たれば `tapPending` に点を入れる（空・ガラスは何もしない）。`onShake`・`onNext` も止まっている間は無視。
- `attachInput`：`SnowInput.attach({ canvas: el.canvas, shakeBtn: el.shakeBtn }, { onTap, onShake, onHelp, onNext })`。
- `handleEvents`：`go`→`sfx.play("flap")`・`light`→`sfx.play("light", e.k|0)`・`kane`→`sfx.play("kane")`・`suzu`・`snowman`・`shake`。`bump`・`land` の行は消す。
- 消す：`stickX/stickY`・`flapPending`・`onStick`・`onFlap`・`el.zone/base/knob/flapBtn`。
- ループ・隠れたら止める・あそびかた・WebGL の案内・コンテキストの扱い（§6.2）・保存は **v96 のまま**。
- **けいそく**（`bench`）：60 秒。自動の飛び方のまま・5 秒ごとに ゆらす（5, 10, … 秒）・6 秒ごとに次の 10 点へ順にタップ（`R_P·normalize` した logic の座標を直接 `tapPending` へ。pick を通さない）：`(1,1,0)`・`(−1,1,0)`・`(0,1,1)`・`(0,1,−1)`・`(1,0,1)`・`(−1,0,−1)`・`(1,−1,0)`・`(0,−1,1)`・`(−1,0,1)`・`(1,0,−1)`。最後の 1 行は v96 の形（`平均 59.8fps・最低 57・45未満 0秒・描く 11回・三角 12800・dpr 3`）。
- **デバッグの命令**（`?debug=1`。`YubiDebug.command(name, fn, { desc, args })`。テストも使う）：

| 命令 | 引数 | 中身 |
|---|---|---|
| `stats` | なし | v96 のまま（`render` に `movers`・`chunks` が増える） |
| `bench` | なし | けいそく |
| `dpr` | `{ n }` | v96 のまま（測るためだけ） |
| `snow` | `{ n }` | v96 のまま（測るためだけ。上限 3000） |
| `goto` | `{ x, y, z }` | **変わる**：`SnowLogic.placeChick(state, x, y, z)`（その向きの上空へ） |
| `tap` | `{ x, y, z }` | **足す**：その向きの星の表面の点を `tapPending` へ（次のコマで行かせる） |
| `cam` | `{ d, beta }` | **足す**：`state.cam.d`（4.5〜14 に切る）・`state.cam.beta`（**度**で受け取り 0〜80° に切って rad で入れる）。**測るためだけ**（既定は変えない） |
| `lightall`・`shake`・`seed`・`advance` | v96 のまま | `lightall` は `CONST.LIGHT_HOLD`（30） |

- **テスト用の窓口** `window.__snow`（`window.SnowTest` も同じ物）：

```js
{ state(), input(), stats(), logic, glOk, noGl, advance(sec), benchResult,      // v96 のまま
  pick(cx, cy),        // renderer.pick（renderer が無ければ null）
  project(),           // → { chick:{x,y}, center:{x,y}, left:{x,y}, right:{x,y}, bottom:{x,y} }（NDC）
                       //   chick＝ひよこの足もと＋上×0.16×CHICK_SCALE・center＝星の中心・left/right＝星の中心 ∓ 2.6×(カメラの右)・bottom＝星の中心 − 2.6×(カメラの上)
  tap(x, y, z) }       // デバッグの tap と同じ
```

### 4.8 保存・効果音（D）

- **保存**：v96 のまま。保存キーは `snowglobe.help`（`"1"` だけ有効。壊れた値・読めないときは「見ていない」扱い）の 1 つだけ。ゲームの中身は保存しない。保存の見張り（X-20・X-24）は要らない。
- **効果音** `YubiSfx.create("snowglobe")`：`flap`（タップの「ぱたっ」。v96 の音のまま）・`light(k)`・`suzu`・`snowman`・`shake`（v96 のまま）・**`kane`（足す：教会の鐘。低めの `bell` 2 つ・vol 0.05）**（＋共通の `start` `toggle`）。**`bump`・`land` は消す**。vol 0.03〜0.07。
- `GAP_SNOW = { flap: 0.15, light: 0.6, suzu: 0.8, snowman: 0.8, shake: 0.9, kane: 1.5 }`（`light` 0.25 → 0.6：寄り道で街灯が続いても うるさくない）。
- `common/sfx.js` 先頭のコメントの一覧（19 行目）も `flap/light(k)/suzu/snowman/kane/shake` に直す。

### 4.9 メニュー（D。ルート `index.html`）

`GAMES` の snowglobe の行：

```js
{ name: "ひよこの スノードーム", desc: "ちいさな ほしの まちを、ひよこが ふわふわ。タップした ところへ とんでいくよ（iPhone 15 いじょう）", url: "games/snowglobe/", noBest: true, art: "snowglobe", tag: "しさくちゅう" }
```

- `tag` は v97（12/19）は つけたまま、**v98（12/23）で外す**。
- `noBest` の扱い（Best の行を出さない・aria-label にベストを入れない）は v96 のまま。
- 絵 `snowglobe`（ART）：**ガラスの球の中の小さな星（雪の球と家・教会の影絵）と ひよこと雪**。台を消す（コードだけ）。

---

## 5. 描画の軽量化（ユーザー決定 2026-12-15「描画処理を軽くするための取り組みは、段階的にしてください。まずは１～３までの取り組みにしましょう」）

### 5.1 第 1 段階（v97・v98 に入れる。v96 のまま続ける）

- ① 描く数を減らす：視錐台カリング（既定）・`far = 35`・最初から面の少ない形・雪の上限 3000。
- ② まとめて描く：灯りは `InstancedMesh` 1 つ・動かない景色は 1 つに結合・動く小物（人・ぼうし・鐘）も 1 つ・影と光の輪と目印も 1 つ・雪は `Points` 1 回・**材質 6 つまで**（Lambert〔景色・ひよこ・動く小物〕／Basic〔光る物〕／Basic＋頂点の色〔影と光の輪〕／Points〔雪〕／Points〔星〕／ガラスの Shader）。
- ③ 1 画素の計算を軽く：影なし（丸い影の絵）・光 2 個（半球＋月。点光源なし）・半透明はガラス 1 枚・後処理なし・`antialias: false`・霧なし・Lambert。
- 星の道・広場・池は、render の地面の材質（Lambert＋`onBeforeCompile`）がフラグメントで「球面上の点と 3 本の大円・広場・池の中心との角度の距離」から塗る（ふちは `fwidth` の幅だけぼかす。三角形は増やさない・M の `planet` の頂点の色は使わない。材質の「Basic＋頂点の色〔影と光の輪〕」は この地面の材質〔星の表面・影・光の輪・目印〕に置きかえ、6 つのまま。**PM 決定** 2026-12-15）。
- 共通：物理の固定刻み・裏で止める・毎コマ new しない（three.js の `Vector3` なども作り置き）。

**見積もり**（テスト GW11 の上限：描く回数 **16 以下**・三角形 **2 万以下**・半透明 **1**・光 **2**）：

| 描く物 | 回数 | 三角形（見込み） | 半透明 |
|---|---|---|---|
| 動かない景色（星の表面＋家 14＋教会＋木＋小さな木＋街灯 12＋雪だるまの体 2） | 1 | 約 7,300 | 0 |
| 灯り（窓・電球・飾り・教会の窓と鐘の光。InstancedMesh） | 1 | 約 1,400 | 0 |
| 木の星（InstancedMesh） | 1 | 40 | 0 |
| 動く小物（人 8・ぼうし 2・鐘 1） | 1 | 約 1,050 | 0 |
| ひよこ（体・はね 2） | 3 | 約 1,100 | 0 |
| 光の輪・丸い影・タップの目印 | 1 | 約 400 | 0 |
| 雪（Points） | 1 | 点 2,000 | 0（切り抜き） |
| 夜空の星（Points） | 1 | 点 220 | 0 |
| ガラス（球 32×24・FrontSide） | 1 | 1,536 | **1** |
| **合計** | **11** | **約 12,800** | **1** |

### 5.2 第 2 段階（実機で測って必要なときだけ。v96 のまま）

| 区分 | 中身 | 順番 |
|---|---|---|
| ④ ピクセル比・解像度・フレームレート | ピクセル比の上限（3 → 2）・動的な解像度・フレームレートの上限 | 1 番目：ピクセル比の上限 2 → 2 番目：動的な解像度 |
| ⑤ オブジェクトのプール | 作り置きで回す | 3 番目 |
| ⑥ 圧縮テクスチャ | KTX2 など | 4 番目（要らない見込み） |

進む条件（iPhone 15 以降の実機で、どれか 1 つ）：①［けいそく］60 秒の平均が 55fps 未満 ②1 秒ごとの fps が 45 未満の秒が 3 回以上 ③10 分で本体が熱くなる・画面が暗くなる ④ユーザーが「カクカクする」「重い」と言う。進むときは PM が計画書に書き、ユーザーに 1 行で知らせてから ④ の 1 番目から 1 つずつ入れる。

### 5.3 測り方（v96 のまま）

`?debug=1` の `stats`・［けいそく］（§4.7）。クラウドの Playwright は性能の目安に使わない。テストは決まった数の上限（GW11）と Node の物理の時間（GL10）で見る。

---

## 6. 対象端末と、動かない環境の扱い（v96 のまま）

### 6.1 対象

iPhone 15 以降で快適（60fps が目安）。必須サイズは iPhone 15（393×852・852×393）と 15 Plus／Pro Max（430×932・932×430）。iPad 縦横は参考（崩れない）。SE 縦横（320×568）は必須にしない（落ちない・メニューへ戻れるは守る）。古い機種でも WebGL2 があれば止めない。

### 6.2 WebGL が使えないとき（落ちない・メニューへ戻れる）

main.js が最初に `webgl2` を試す。次のどれかなら `#noGlCard` を出す（コンソールエラーを出さない）：①`webgl2` が作れない ②`render.js` が 8 秒たっても `snowrender` を知らせない ③`SnowRender.create` が例外 ④遊んでいる途中に `webglcontextlost` → 見えている間だけ 5 秒数えて、戻らなければ出す。④の案内は `webglcontextrestored` で閉じて続く。②の案内も、あとで `render.js` が `ok: true` で来たら閉じて始める。①③の案内は閉じない。

### 6.3 オフライン

`sw.js` の `APP_FILES` の snowglobe の 9 つは v96 のまま（**ファイルが増えないので変えない**）。版上げで `CACHE_VERSION` だけ変わる。

---

## 7. 触るファイル（まとめ）

| ファイル | 担当 |
|---|---|
| `games/snowglobe/logic.js`・`tests/cases/snowglobe-logic.mjs` | A |
| `games/snowglobe/render.js` | B |
| `games/snowglobe/models.js` | M |
| `games/snowglobe/input.js`・`main.js`・`index.html` | C |
| `common/sfx.js`（`SNOWGLOBE`・`GAP_SNOW`・先頭のコメント）・ルート `index.html`（snowglobe の行・ART） | D |
| `tests/cases/snowglobe-ui.mjs`・`tests/mutants/mutate.mjs`（snowglobe の行）・`tests/run.mjs`（GW の題）・`tests/README.md`・`tests/design.md` | E |
| `common/version.js`・`sw.js` の `CACHE_VERSION` | F |
| `docs/snowglobe-contract.md`・`docs/handoff.md` | PM（CLAUDE.md は触らない） |

A・B・M・C・D は同時に始める（B は A ができるまで §4.2 の形の偽の state で描いてよい）。E は A〜C のあと。

---

## 8. テスト（番号は v96 の実物のテストの番号に合わせた）

### 8.1 GL（Node で logic.js を `require`。担当 A。すべて smoke・GL10 だけ full）

| 番号 | 扱い | 中身 |
|---|---|---|
| GL1 | 直す | 公開する物が §4.2 の 11 個・state の形（§4.2）・同じ種と入力で state が全部同じ・dt の分け方で同じ・ちがう種でちがう雪・`Math.random` を呼ばない |
| GL2 | 作り直す | 自動で飛ぶ：入力なし 120 秒で ①alt はいつも `[ALT_MIN, ALT_MAX]` ②speed ≧ 0.3 ③寄り道 4 か所以上・同じ所へ続けて行かない ④40 秒以上 着かないことが無い ⑤どの 3 秒でも alt の幅 ≧ 0.1（ALT_CLEAR 0.35 で満たす。**決定** #27） ⑥`ph` が進み続ける |
| GL3 | 作り直す | 球面の決まり：10 分で `|q| = 1 ± 1e-9`・`|足もと| = R_P + alt（±1e-6）`・`u·f ≈ 0`・極（±x・±y・±z の上）を通っても数が飛ばない・**`yawRate > 0` で左へ回る**（§3.2） |
| GL4 | 作り直す | タップ：①`go` が 1 回 ②「表面の距離 ÷ V_GO ＋ **5** 秒」以内に着く（**決定** #26：後ろのタップの U ターン分） ③着いたら 6 秒 circle・目当てから 0.6 以内 ④そのあと wander ⑤途中のタップで目当てが変わる ⑥真下なら すぐ circle（go も出る） ⑦NaN・長さ 0 の点は無視 ⑧家の `r + TAP_SNAP` の中のタップは その家が目当て（`goal.k`）・外なら `k = −1` ⑨種 50 通り×ランダムな点で全部着く・どれも ② の時間以内（`V_CIRCLE/TURN_MAX ≦ ARRIVE` も数で） ⑩`next` で目当てが変わり wander |
| GL5 | 作り直す | `raySphere`：当たる・外れる・後ろ・接する・原点が中・NaN・d の長さ 0。近い方の交点を返す |
| GL6 | 直す | 種 20（full は 200）× 60 秒・ランダムなタップと ゆらす と next：頭（足もと＋0.51）がいつも中心から 3.85 以内・**物のふち＋0.10 の中では alt ≧ h + 0.2**・数が有限 |
| GL7 | 作り直す | ①カメラはいつも中心から `CAM_DIST ± 0.2` ②ひよこへの向きと見る向きの角 ≦ 25° ③見る向きの回る速さ ≦ 0.9 rad/s（ランダムな 60 秒の全部の刻み） ④circle の 6 秒で カメラの F の変わりが 20° 以下 ⑤ゆらす で 0.4 秒ゆれる・calm はゆれない ⑥上の向きは見る向きに直交・長さ 1 ⑦`camera(state, out)` が out を返す |
| GL8 | 直す | dt＝NaN・負・Infinity・10 秒・文字、入力（tap・tx・ty・tz・shake・next）＝NaN・文字・null・±1e9 でも全部有限・時間は 1 回 0.1 秒まで・壊れた数（q・alt・mode・cam）を直す |
| GL9 | 直す | 雪：数が変わらない・既定 2000・calm 800・上限 3000・全部の粒が `R_P ≦ r ≦ 3.92`・中心へ降りる（10 秒で平均の r が減る）・着いた粒は 3〜6 秒で `[3.3, 3.9]` から降り直す・ゆらす で止まっていた粒の 80% 以上が舞う（外向き） |
| GL10 | 直す（full・`flaky` の印は今のまま） | 雪 2000＋人 8＋灯り 30 で `step(1/60)` の中央 0.5ms 以内・1 刻みの中央 0.25ms 以内 |
| GL11 | 直す | 家に近づくと `light` 1 回・**30 秒**で消える・3 秒以内のくり返しは音なし・街灯で `light`・木で `suzu`・雪だるまで `snowman`・**教会で `kane`（`light` は出ない）**・小さな木は何も出さない。bump の確かめは消す |
| GL12 | 直す | 保存の検証（`loadHelp` は `"1"` だけ true・壊れた値でも落ちない）・**町の決まり**：教会 1・木 1・雪だるま 2・家 ≦ 14・街灯 12・道 3・広場 6・池 1・どの建物も道から `max(0.26, (r+0.20)/R_P)` rad 以上・広場から 0.40 rad 以上・どの 2 つも表面の距離 ≧ r の和 ＋ 0.05・n が単位・f が接平面の単位・lights と SCENE の並びが同じ。スティックの曲がりは消す |
| GL13 | 足す | 人：120 秒で いつも表面の上・自分の道から `0.05 ± 0.01` rad・右側通行・どの建物とも `r + 0.05` 以上はなれる・速さが範囲の中・前が接平面・ゆらす で 1 秒止まる・`personPos` が out を返す |

### 8.2 GW（画面。担当 E。smoke は GW1・GW2、ほかは full。WebKit の smoke は GW1・GW2）

| 番号 | 扱い | 中身 |
|---|---|---|
| GW1 | 直す | 開く（v96 の確かめ）＋ **`#stickZone`・`#flapBtn` が無い** |
| GW2 | 残す | WebGL なし |
| GW3 | 直す | ゆらす・← メニュー・？・♪ が 44px 以上・［ゆらす］で雪が舞う（`shake` の音・`aria-disabled`・すぐの 2 回目は効かない）・♪ でオン・オフ。ふわっ・スティックの確かめは消す |
| GW4 | 作り直す（CDP・Chromium だけ） | タップ（CDP のタッチ）：星の真ん中をタップ → `mode === 'go'`・目当てが `pick` の点から 0.1 以内、または吸い付いた物の点（`goal.k ≥ 0` で、その物と pick の点の表面の距離 < `r + TAP_SNAP`。**決定**：吸い付きを入れたため）・`flap` の音／40px のドラッグ → 変わらない／2 本指 → 変わらない／空をタップ → 変わらない／pointercancel → 変わらない |
| GW5 | 直す | X＝ゆらす（`shake` の音）・？＝あそびかた・Enter＝つぎへ（`goal.k` が変わる）・矢印とスペースでは何も変わらない（mode・goal・shakeT）・入力欄に打っても動かない |
| GW6 | 作り直す | 構図：4 つの大きさで `advance(5)` のあと `__snow.project()`：ひよこの NDC が画面の中（縦長は y ∈ [0.0, 0.6]）・星の中心も画面の中・縦長は星そのものの左右の端（半径 2.0 に換算＝`(right.x − left.x)/2 × 2.0/2.6`）の間が横幅の 80〜97%（星の左右が切れない。**PM 決定 2026-12-15**：縦長の星を大きく）・横長は星そのものの下の端（半径 2.0。`center.y + (bottom.y − center.y)×2.0/2.6`。**PM 決定 2026-12-15**：2.6 → 2.0。家の下は切れてよい）の y が −1.0 より上（星がまるごと入る）・上の行の点に夜空の色がある |
| GW7 | 直す | メニューへ戻る（v96 のまま）・カードの説明が新しい desc（「ちいさな ほし」「iPhone 15」）・Best の行が無い・v97 は しさくちゅう の札がある |
| GW8・GW9・GW12・GW13 | 残す | 保存・中断・render.js が来ない・コンテキストを失う（番号も中身もそのまま） |
| GW10 | 直す | 画面内：ゆらす・メニュー・？・♪ が画面内（safe-area の内側）・44px 以上・重ならない・横スクロール無し・canvas が全面・［はじめる］へ届く。スティック・ふわっ は外す |
| GW11 | 直す | 描く回数 ≦ 16・三角形 ≦ 2 万・半透明 1・光 2（点光源 0）・影なし・雪 ≦ 3000 で既定 2000・ピクセル比は端末のまま・**`movers === 8`・`chunks === 1`**（**決定**：区画をやめたため）・calm で雪 800・`wobT` と `cam.shakeT` が 0 のまま（ゆらしても） |

`tests/run.mjs` の GW の題を「開く・WebGL なし・ボタン・タップ・キーボード・構図・戻る・保存・中断・画面内・描く数・部品が来ない・コンテキスト」に直す（E）。

### 8.3 MG（変異。**snowglobe の分だけ流す**。置換元が今のコードに 1 回だけあることを確かめる。担当 E、logic の置換元は A と合わせる）

| 扱い | 番号と中身（見つけるテスト） |
|---|---|
| 消す（置換元が無くなる） | MG2（ガラスの当たり）・MG4・MG22（ふわっ）・MG23（天井）・MG24（地面）・MG25（house0 の手置き）・MG18・MG29（スティック・ふわっ・キーボードの入力） |
| 残す（置換元の文字だけ直す） | MG9 灯りが消えない（GL11）・MG10 音の間 0（GL11）・MG12 loadHelp（GL12）・MG19 隠れても止まらない（GW9）・MG21 WebGL 案内なし（GW2）・MG26 ゆらすの間 0（GL9）・MG27・MG28（GW13。main.js は変えないので そのまま） |
| 足す | MG30 q を正規化しない（GL3）・MG31 raySphere が遠い方の交点（GL5・GW4）・MG32 circle の間もカメラが前を追う（GL7）・MG33 人の速さ 0（GL13）・MG34 寄り道の次を選ばない（GL2）・MG35 道からのはなれ 0（GL12）・MG36 雪が外向きに落ちる（GL9）・MG37 タップを無視（GL4）・MG38 ドラッグもタップにする（`TAP_SLOP` を 9999。GW4）・MG39 高さの上限を外す（GL6）・MG40 ARRIVE を 0.05（つかまらない回り。GL4） |

### 8.4 流すテスト（ONLY）

- A：`node tests/run.mjs smoke`（GL は Node で速い）→ `ONLY=GL1,GL2,GL3,GL4,GL5,GL6,GL7,GL8,GL9,GL11,GL12,GL13`。
- E：`ONLY=GW1,GW2,GW3,GW4,GW5,GW6,GW7,GW10,GW11`（Chromium）。
- 公開の前（F）：CLAUDE.md §5 の 3 つ（Chromium smoke・full、WebKit smoke〔`HEADED=1 BROWSER=webkit WORKERS=1 xvfb-run -a`〕）。変異は `node tests/mutants/mutate.mjs both` を snowglobe の分だけ（ロジックを作り直すので流す）。

---

## 9. 日程と版（ユーザー承認：12/19 と 12/23 の 2 回）

| 日 | 段 | 中身 | 関門 |
|---|---|---|---|
| 12/15 | 段 0 | 計画をユーザーに見せる・答え（すべて おすすめ）・この約束を第 2 版に | — |
| 12/16 | 段 1 | A・B・M・C・D 同時。A は GL1〜GL5 を先に | GL1〜GL5 合格 |
| 12/17 | 段 1 | つなぐ。B が構図を合わせる（iPhone 15 縦横・15 Pro Max 縦横の写真 4 枚を PM が見る）。A は GL6〜GL13 | GL 全部合格・写真で「星がまるごと・ひよこが見える」 |
| 12/18 | 段 2 | E が GW・MG を直す | 関門 3 つ |
| **12/19** | **v97（試作）** | 札「しさくちゅう」つき。ユーザーの承認 → 公開。iPhone 15 で触ってもらい［けいそく］の 1 行と感想をもらう | 3 つとも合格・MG を全部見つける |
| 12/20 | 段 3 | 感想で数値（§3.4）を直す（直したらこの約束も）・第 2 段階の条件に当たれば ④ の 1 番目 | 直したテスト |
| 12/21 | 段 4 レビュー | 作り直しなので 6 観点（技術・性能 Opus／UX・中毒性・品質・アクセシビリティ Sonnet。中毒性は 1・6・8・9・10 だけ） | — |
| 12/22 | 直し | 指摘を直す（W-03） | 指摘に当たるテスト |
| **12/23** | **v98（仕上げ）** | 札を外す。関門 3 つ → 変異 MG → ユーザーの承認 → merge・fast-forward の push | 3 つとも合格 |
| 12/24〜25 | 予備 | 実機の確認（2 回開き直して版を見る） | — |

- 版を上げるのは F：`common/version.js` の `version`・`date` と `sw.js` の `CACHE_VERSION` を一緒に（日付は公開する日）。公開までに master が進んでいたら次の番号。
- 12/19 に間に合わないときは、試作を飛ばして 12/22 に v97 を 1 回だけ出す（12/23 の期限は守る）。外す順：教会の鐘のゆれ → 人の足の動き（上下だけ）→ こおった池 → 小さな もみの木。
- 後回し（v98 より後の候補。今は作らない）：指で星を回す／ひよこが屋根に止まる／人が家に入る／時間で夕方→夜／オーロラ／雪が積もる・足あと／全部ともったお祝い／音楽。

### 9.1 実機で確かめる項目（12/19・12/23）

1. ［けいそく］：60 秒平均 55fps 以上・45 未満の秒 2 回以下。
2. 縦・横で、星がまるごと丸く見え、ガラスの球と雪と夜空でスノードームに見える。台は無い。
3. ひよこが パタパタ（はね）と ゆらゆら（上下）して見える。大きさは見やすいか。
4. 何もしないで 3 分見て飽きないか（寄り道・灯り・鐘・人）。
5. 5 分見て酔わないか。
6. 星のタップで そこへ飛んで行って くるっと回る。ドラッグや 2 本指では何も起きない。
7. ［ゆらす］：ぜんたいが ゆれて雪が舞う・1 秒は押せない。
8. 人が道を歩き、建物にぶつからない。教会・街灯・家に灯りがともる。
9. 10 分見て本体が熱くならないか・画面が暗くならないか。
10. 「視差効果を減らす」をオンで、ゆれが無く雪が少ない。
11. ホーム画面のアプリを 2 回開き直して版の表示（`v97`／`v98`）。

---

## 10. 決定（計画書 docs/plans/snowglobe-planet.md との食い違いを、この約束で決めた所）

| # | 所 | 計画書 | 約束（決定） | 理由 |
|---|---|---|---|---|
| 1 | §3.2 ひよこの基準の形 | 上 +Y・前 +Z・**右 +X**、前へ進むのは「体の右の軸 +X まわり」 | 上 +Y・前 +Z・**左 +X（右 −X）**。前へ進む式は同じ（+X まわりに +ds/ρ）で、+X は体の左の軸 | 右手系で前 +Z・上 +Y なら右は −X（v96 の「右へ回ると yaw が減る」とも同じ） |
| 2 | §3.2 回る向き | `ψ > 0` の向きは A が決める | `yawRate > 0` は左へ回る | 上の式から決まる。GL3 で確かめる |
| 3 | §3.3.1 かじ取りの角 e | 右が正 | **左が正**（`e = atan2((f×d)·u, f·d)`） | 右を正にすると `ψT = K·e` で逆へ回る |
| 4 | §3.3.2 高さ | `altT = 近くの物（ひよこから 0.6）の高さ＋0.30`・`ALT_TAU 1.2`・bob を足すだけ | 物ごとに先回りの `lift`・`ALT_TAU 0.6`・`floor`（物のふち＋0.10 の中は h＋0.2 より上）で切る式 | 計画書の式だと ゆらゆら（−0.17）と遅れで「物の高さ＋0.2 より上」（GL6）を割る |
| 5 | §3.6 教会・大きな木の高さ | 1.0（木は v96 の 0.55 倍） | **0.9**（木は 0.5 倍） | 1.0 だと物の上で floor 1.2〜上限 1.3 の幅が 0.1 しかなく、ゆらゆらの幅（GL2 ⑤）が出ない |
| 6 | §3.8 灯りの近さ | 物の点 n·(R_P＋ayUp) とひよこの点の 3D の距離 < reach（教会 1.0・家 0.8・街灯 0.7・木 0.8・雪だるま 0.7） | **表面の距離** < reach（教会 0.8・家 0.6・街灯 0.5・木 0.6・雪だるま 0.5） | ひよこは物の上で高く飛ぶ（#4）ので、3D の距離では家・教会の灯りがほとんど つかない |
| 7 | §3.3.1 タップの吸い付き | 点が物の reach の中なら その物 | 物の `r + TAP_SNAP(0.15)` の中で いちばん近い物 | reach だと町のほとんどのタップが どれかの家に吸い付き、「タップした所へ飛ぶ」にならない |
| 8 | §3.6 置ける条件 | 道から 0.26 rad・交差点から 0.40 rad | 道から `max(0.26, (r+0.20)/R_P)`・広場から 0.40・どの 2 つも r の和＋0.05 以上（街灯を先に置く） | 教会・大きな木が道の人に近すぎる（GL13 の r＋0.05 を割る）・街灯と家が重なりうる |
| 9 | §3.6 池の場所・SCENE の並び・id | 「北と南の間・家の無い所」・並び無し | `normalize(0.7, 0.3, −0.7)` にいちばん近い候補・並びは 教会→木→雪だるま→家→街灯→小さな木・id を表に | 作る人が迷わないように |
| 10 | §3.7 右側通行の向き | 「向きで右側通行」 | `side = −sign(v)·P_SIDE` | 道の向き e1×e2＝n から決まる |
| 11 | §3.8 教会の出来事 | 音 `kane` | `kane` だけ出す（`light` は出さない） | 音が 2 つ重ならない |
| 12 | §3.9 ゆらす の跳ねと ぜんたいのゆれ | 高さ +0.25・はね 0.6 秒速い／`world` を傾ける（軸なし） | `HOP_A 0.25`・`HOP_T 0.6`・alt の上限で切る／軸はカメラから星の中心への向き | 上限（ガラス）を守る・軸を決める |
| 13 | §3.11・§4.2 公開する物 | 10 個（`placeChick` なし） | `placeChick` を足して 11 個 | デバッグの `goto`（向きの上空へ）にクォータニオンの計算が要る |
| 14 | §4.2 goal の形 | `goal {x,y,z,id,t}` | `goal {x,y,z,k,t}`（k＝SCENE の番号、物でない点は −1） | 毎刻み文字を作らない・GW5 は `goal.k` で見る |
| 15 | §4.2 camera() | `camera(state)` | `camera(state, out?)` | 毎コマ new しない |
| 16 | §4.3 FAR | 30 | 35 | 夜空の星（20〜24）がカメラから最大 32.5 |
| 17 | §4.3 視野角 | 縦長：式（約 76°）・横長 50° | `2·atan(max(tPort, tLand, tBot))`（§4.3。下限 58° は PM 決定 2026-12-15 でやめた） | 横長 50° だと星の下のふちが切れる・58° では横長の星が小さい（画面の高さの約 38%） |
| 18 | §4.3・§5.1・GW11 区画 | 6 区画・星の裏を描かない・`chunksVisible` | 1 つにまとめる・`chunks === 1` | カメラが遠く、星の裏の建物も地平線の上に見えるので省ける物がほぼ無い（−0.6 の条件だと見える物を消す）。描く回数も 15 → 11 に減る |
| 19 | §4.1 input.js の担当 | §4.4 の見出しは「I」・§7.1 は C | C | §7.1 の割り当てに合わせた |
| 20 | §4.5 Enter | Enter＝つぎへ | ボタン・リンク・入力欄にいるときは呼ばない | ［？］などにいるときの Enter と重ならない |
| 21 | §4.7 __snow.project() | 「ひよこ・星の中心の画面の位置」 | `{ chick, center, left, right, bottom }`（星の左右と下の端も） | GW6 の「星の左右の端が横幅の 80〜100%」「横長で星がまるごと入る」を確かめるため |
| 22 | §8.2 GW4 | 目当てが pick の点から 0.1 以内 | pick の点から 0.1 以内、または吸い付いた物の点 | #7 の吸い付きと合わせた |
| 23 | §4.1 PM の触るファイル | `CLAUDE.md` の本数の行 | 触らない（15 本のまま） | PM の指示 |
| 24 | §3.2 前へ進む角 | `ds/ρ`（ρ＝R_P＋alt） | `go` だけ `ds/R_P`、ほかは `ds/ρ` | ρ のままだと表面での速さが V_GO·R_P/ρ（約 0.62）で GL4② の時間に間に合わない。全部 R_P だと GL4③・GL7④ を割る（A の試し。go→circle で表面での速さが約 3 割落ちる所は実機で見る） |
| 25 | §3.3.1 始めの recent | — | `[木, 教会, −1, −1]` | 第 2 版の `[教会, −1, −1, −1]` だと木の次にまた木を選べる（GL2③） |
| 26 | §8 GL4②⑨ の時間 | 表面の距離 ÷ V_GO ＋ 3 秒 | ＋ 5 秒 | 後ろをタップしたときの U ターン（TURN_MAX 1.3 で約 2.8 秒）が入らない |
| 27 | §3.4 ALT_CLEAR | 0.30 | 0.35 | 物の上で 目当て（h＋0.30）と floor（h＋0.20）の間が 0.1 しかなく、ゆらゆらの下が切られて GL2⑤ を割った（0.096） |
| 28 | §3.6 池 | 「いちばん近い候補を 1 つ使う」 | 半径 `POND_RAD·R_P` の置いた物として、道・広場・物との はなれの決まり（5）を同じに当てる。上に建物は置かない | 池と家が重ならないように |
| 29 | §3.6 家・家・小さな木 の番号送り | — | 置けたときだけ番号が進む。その種類で置けない候補は飛ばす（ほかの種類は試さない） | 作る人が迷わないように |
| 30 | §3.6 置けた数 | 見込み：家 14 前後 | 教会 1・大きな木 1・雪だるま 2・家 12・街灯 12・小さな木 6（計 34・灯りのある物 28）。教会 (0.67, 0.48, 0.56)・木 (−0.69, 0.61, −0.40) | A が数えた |
| 31 | §3.10 上の向き | `sin β·U + cos β·F` | それを見る向き（カメラ→見る点）に直交させて長さ 1 | 見る点は星の中心でなく LOOK_K·足もとなので、そのままだと直交しない（GL7⑥） |
| 32 | §3.2・§3.11 create・placeChick の alt | `alt = altBase = ALT_CRUISE` | `altBase = ALT_CRUISE`・`alt` は §3.3.2 の式（floor 込み） | 最初のコマから「物の上で h＋0.2 より上」（GL6） |
