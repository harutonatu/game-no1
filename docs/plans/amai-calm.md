# あまいものあつめ：ぽつんとしたドットの多い 6 面を直す（計画書）

- 作成：2026-12-07（計画担当・Opus）。状態：**計画は承認ずみ**（ユーザー「直し方以降はおっけー」「終わったら公開してください」「サブエージェントを増やして早めて」）。
- ユーザーの言葉（そのまま）：「102年の挑戦。めちゃくちゃ難しいんだけど、なんでこんな難しい？」「ドットの大きさは変えない、同じ色のドットが隣り合っている数を増やす、」「今は同じ色が隣り合っていないドットが多く、難易度が上がっている。」「いや、やっぱり200くらいを上限としましょう」「まって、さっきの一覧の1のみ、対応して」
- 対象（一覧の 1。この 6 枚だけ。ほかの 344 枚は 1 文字も変えない）：

| 面 | id | 地図の正（書きかえるファイル） | 元の絵（主役の印を作る入力） | 入る絵のファイル |
|---|---|---|---|---|
| 58 | pandahanabatakebooru | docs/plans/amai-bg/out/pandahanabatakebooru.txt | docs/plans/amai-more2/pandahanabatakebooru.py | pictures-d.js |
| 102 | pandahanabatakenemuru | docs/plans/amai-bg/out/pandahanabatakenemuru.txt | docs/plans/amai-more2/pandahanabatakenemuru.py | pictures-d.js |
| 117 | nekohoshizorahon | docs/plans/amai-parts/out/nekohoshizorahon.txt | docs/plans/amai-parts/compose.py（combos の行） | pictures-e.js |
| 126 | nekohanabatakebooru | docs/plans/amai-bg/out/nekohanabatakebooru.txt | docs/plans/amai-more2/nekohanabatakebooru.py | pictures-d.js |
| 176 | usagihanabatakebooru | docs/plans/amai-bg/out/usagihanabatakebooru.txt | docs/plans/amai-more2/usagihanabatakebooru.py | pictures-d.js |
| 188 | kumahanabatakebooru | docs/plans/amai-bg/out/kumahanabatakebooru.txt | docs/plans/amai-more2/kumahanabatakebooru.py | pictures-d.js |

## 1. どこを直すか（決定）
- **書き出した地図の正（`out/<id>.txt`）を直し、build.js で pictures-d.js・pictures-e.js を書き出し直す。** pictures-*.js は手で直さない（約束 §2.6）。
  - 確かめた事実：今の build.js を流すと pictures-a〜h.js は 1 文字も変わらない。6 枚の out を差しかえて流すと、変わるのは pictures-d.js（5 枚）と pictures-e.js（1 枚）だけ。
  - 元（bg.py・amai-more2/<id>.py・compose.py）は直さない。理由：5 枚のぽつんは bg.py のうめた空ではなく、元の絵の `bg_flower`（花畑の 1 マスの花・黒い点・丘の市松）にある（102 面は 338 こ中 335 こが元の絵の中）。元の .py は 1 枚ごとに部品を写した別ファイルで、直すと同じ部品の他の絵とずれ、bg.py を流し直す手間も増える。
  - 「直す台本」を `docs/plans/amai-calm/` に残す（同じ結果をもう一度作れるように）。**注意**：bg.py・compose.py を流し直すと 6 枚の out が元に戻る。amai-calm/README に「流し直したら calm を流す」と書く。
- **主役の印（マスク）**：元の絵を流して「どの行の部品が最後に描いたマスか」を記録して作る（試作 `mask_more2.py`・`mask_parts.py`）。
  - `M`＝主役・小物・かげ（変えない）、`o`＝場所の物（ひまわり・ちょうちょ・雲。変えない）、`b`＝背景の模様（bg_flower・flower_row・tulip）、`.`＝bg.py がうめた所。**変えてよいのは `b` と `.` だけ。**
  - 117 面は compose.py と同じ手順で背景→かげ→主役を描き、主役（end() で重ねたマス）を `M`、かげを `s`。変えてよいのは `.`（背景の部品）だけ。

## 2. 直し方（決定。試作 `calm2.js`）
背景のマスだけで、次の順に直す（地図の幅・高さ・角砂糖の数・空き `.` は変えない）。
1. 背景の 3 マス以下の小さなかたまりのうち、地が空（S・W・B）でないもの：
   - くろ `K` の点・すじ（丘の市松・花の間の黒い点）→ まわりで一番多い色でうめる。
   - 花の色（K 以外）→ **2×2 の花**にそろえる（となりの花とくっつく・はみ出すときは、うめる）。
2. のこったぽつん（空の星など）は、となりの背景のマス 1 つを同じ色にして **2 マスの組**にする（組にした相手の元の色の仲間をぽつんにしない所だけ。右→左→下→上）。組にできなければ、まわりで一番多い色にする。
- 主役・場所の物は 1 マスも変えない（6 枚で確かめた：`M`・`o`・`s` の変化 0）。

### 2.1 試作の結果（事実。各 40 回、all.js と同じ遊ばせ方。ゆるい＝loose）
| 面 | id | ぽつん 前→後 | 3 マス以下のかたまり 前→後 | 箱 前→後 | ゆるい 前→後 | でたらめ7割 前→後 | 変えたマス |
|---|---|---|---|---|---|---|---|
| 102 | pandahanabatakenemuru | 338 → **71** | 373 → 118 | 107 → 75 | 0 → **10** | 0 → 0 | 297 |
| 117 | nekohoshizorahon | 264 → **41** | 319 → 119 | 80 → 70 | 0 → **18** | 1 → 8 | 202 |
| 126 | nekohanabatakebooru | 291 → **100** | — → 157 | 74 → 64 | 0 → 2 | 0 → 1 | 223 |
| 188 | kumahanabatakebooru | 286 → **67** | — → 145 | 80 → 65 | 0 → 1 | 0 → 0 | 263 |
| 176 | usagihanabatakebooru | 279 → **63** | — → 161 | 85 → 65 | 0 → 0 | 0 → 0 | 249 |
| 58 | pandahanabatakebooru | 273 → **62** | — → 133 | 90 → 79 | 0 → 1 | 0 → 0 | 276 |
- 37〜350 面の真ん中：ゆるい 10/40・でたらめ7割 4/40・箱 66。
- ちょうせん（わく 2 つ）は 117 面 0 → 1 のほかは 0 のまま。
- §2.6 の決まり：6 枚とも parsePicture OK・大きさ同じ・角砂糖同じ・色の数同じ・各色 3 個以上・2×2 の地図でない。
- 比べ：**組にするだけ**（`calm.js`。花を 2 マスの組にするだけ・見た目はほぼそのまま）だと、ぽつんは 6 枚とも 47〜102 まで減るが、ゆるいは 0 のまま（117 面だけ 7）。**ぽつんの数だけでは難しさは下がらない**（小さなかたまりの数が残るため）。
- 比較画像：`docs/plans/amai-calm/compare-6.png`（6 枚。左が今・右が直し）、1 枚ずつ `docs/plans/amai-calm/pair-<id>.png`。

### 2.2 結果（v93 で採った地図。ユーザー「絵、粗すぎないか」「ポツンを200前後に調整して。全てです」「優しく遊んで0〜2回程度はクリアできるくらいに調整して」のあと。上の c2・比較画像は採らなかった試作）
台本：`docs/plans/amai-calm/partial/<面>-<id>.js`（`node <台本> <元の out> <印> <出力> <止める数> <種>`。印は mask_more2.py／mask_parts.py で作る）。
| 面 | ぽつん 後 | ゆるい 後 |
|---|---|---|
| 58 | 199（変えたマス 41・種 58・止める数 200） | 0/40 |
| 102 | 200（96・種 102・200） | 2/40 |
| 117 | 197（35・種 29・200。種 117 は ゆるい 14〜20 で多すぎ） | 2/40 |
| 126 | 200（49・種 126・200） | 1/40 |
| 176 | 199（40・種 176・200） | 3/40 |
| 188 | 184（48・種 188・185。くきのある花は 188-protect.js で守る） | 1/40 |

## 3. 作業の割り振り（並列）
共通：計画とちがう・迷う所があれば、直さずに止まって報告する。git は使わない（PM の worktree に書くだけ。コミットと公開は Haiku の担当 F）。

### 担当 0（Sonnet・最初に 1 人）：道具を置く
- 編集してよい：`docs/plans/amai-calm/`（新しいフォルダ）だけ。
- scratchpad の `mask_more2.py`・`mask_parts.py`・`calm2.js`・`calm.js`・`iso.js`・`comp.js`・`sheet.py`・`meas.js` を写し、パスを `__dirname` 基準に直す（scratchpad のパスを残さない）。`README.md` に使い方・§1 の注意を書く。
- 合格：`python3 mask_more2.py pandahanabatakenemuru` などが元の絵と一致して印を書く。

### 担当 A1〜A6（Opus・1 枚 1 人、6 人並列。見た目の判断が要る）：絵の直し
- 編集してよい：自分の 1 枚の `out/<id>.txt` と `docs/plans/amai-calm/<id>-mask.txt`・`<id>-before-after.png`・`<id>.md`（結果）だけ。build.js は流さない（pictures-*.js を同時に書くため）。
- 手順：① 印を作る → ② `node calm2.js <out> <mask> <out>` → ③ `sheet.py` で左右の PNG を見る → ④ `meas.js`（自分の 1 枚だけ差しかえ、写しの games で測る）。
- 合格の基準：(1) ぽつん **200 以下**（すべて）(2) 主役・場所の物（`M`・`o`・`s`）の変化 0 (3) §2.6：parsePicture OK・大きさ・角砂糖・色の数が同じ・各色 3 個以上・2×2 の地図でない（`docs/plans/amai-parts/check.js` と同じ確かめ）(4) 目で見て場所（花畑・星空）と主役がすぐ分かる。
- 目安（届かなくても止めない。結果に書く）：ゆるい 6/40 以上（XXL の真ん中 10/40）。
- 絵ごとの注意：
  - **102**（A1）：試作で合格・目安も届いた（ゆるい 10）。そのまま使ってよい。
  - **117**（A2）：試作で合格（ゆるい 18）。空の星が 2 マスの横線になるのを目で見て、気になれば星だけ縦の組（下→上を先）にしてよい。
  - **126・176・58**（A3〜A5）：ぽつんは合格だが、ゆるいが 0〜2。丘（y≒10〜25）と花の列（flower_row）の小さなかたまりが残っている。花の列の十字の花を 2×2 の花にまとめる（くきの G は残す）のを試してよい。
  - **188**（A6）：bg_flower が seed つきの別版で、くきのある背の高い花がある。試作では くき・花が崩れて見た目が荒れた（`docs/plans/amai-calm/pair-kumahanabatakebooru.png`）。**くきのある花（G のくき＋花びら）は残し**、黒い点と 1 マスの花だけを直す。
  - 目安に届かない絵があれば、A は「ぽつん 200 以下」で止めて報告する（花をもっと減らすかは PM が決める）。

### 担当 B（Haiku・A がそろってから）：書き出し
- 書いた命令のほかの道具（会話を作る・メッセージを送る・予定を作るなど）は使わない。
- `node docs/plans/amai-redraw/build.js` を流し、`git diff --stat games/` で pictures-d.js・pictures-e.js だけが変わったことを確かめる（ほかが変わったら止めて報告）。

### 担当 C（Sonnet。A と並列で始めてよい）：テストと基準
- 編集してよい：`tests/cases/amai-logic.mjs`・`tests/ref/make-amai-ref.mjs`・新しい `tests/ref/amai-calm6-v93.json`・`tests/mutants/mutate.mjs`・`tests/README.md`。
1. **AL29 を 6 面だけ作り直す**：`amai-1-250-v89.json` は変えない（「作り直さない」のまま）。AL29 は 58・102・117・126・176・188 面だけ、新しい表 `tests/ref/amai-calm6-v93.json` と比べ、ほかの 244 面は v89 の表と比べる（smoke の id・段・pick・paramsFor・picSig・地図 FNV、full の盤と答え）。`make-amai-ref.mjs` に `--levels 58,102,117,126,176,188` と出力先の引数を足し、その 6 面だけの表を作る（表は B の書き出しのあとに作る）。題を「1〜250 面が v89 の表と同じ（ぽつんを直した 6 面は v93 の表）」に。251〜350 面の保存の見本 4 つ（255・299・320・349 面。6 枚を使っていない）はそのまま。
2. **新しい AL34**（smoke・node）：「ぽつんを直した 6 枚（上の id）は、ぽつんとしたドット（上下左右に同じ色が無い角砂糖）が 200 以下」。数え方は試作 iso.js と同じ（地図の文字で数える。左右反転でも同じ数）。あわせて「6 枚の id が PICTURE_ORDER の 58・102・117・126・176・188 面にある」も確かめる（並びが変わったら気づく）。
3. **AL17 の 180 面の保存の見本（nekohoshizorahon）**：絵が変わったので目印が合わなくなる（`saveFits` が false → その面の最初から。課題 AM-18 の動き）。この行を見本の表から外し、別の確かめ「180 面の nekohoshizorahon の古い保存は、validateSave で読めて、saveFits が false、createLevel はそのまま作れる（落ちない）」にする。ほかの 7 つの見本は前のまま。
4. **変異 MA144**（ルール・games/amai/pictures-d.js）：102 面の絵の 1 行を直す前の行に戻す（ぽつんが増え、地図 FNV が変わる。見つける：AL34・AL29）。置きかえる文字は B の書き出しのあとに決める。
- 迷う所：AL2 などほかの絵のテストは変えない。

### 担当 D（Sonnet。A と並列）：約束・計画書・課題表の書き写し（W-09）
- 編集してよい：`docs/ari-contract.md`・`docs/plans/amai-calm.md`（この計画書を写す）・`docs/issues.md`・`docs/issues-done.md`・`docs/handoff.md`。
- 約束 §2.6 に足す：「**2026-12-07 ぽつんとしたドットの多い 6 枚を直した**（ユーザーの言葉を引用）：58・102・117・126・176・188 面の地図の正（out/<id>.txt）の背景だけを docs/plans/amai-calm/ の台本で直した（黒い点をうめる・花を 2×2 に・のこりを 2 マスの組に）。主役・場所の物は変えない。この 6 枚はぽつん 200 以下（テスト AL34）。bg.py・compose.py を流し直したら calm を流す」。
- §2.6 の「1〜250 面は v89 から変えない」の所に「（6 面を除く。AL29 は 6 面を v93 の表と比べる）」を足す。§4.2（途中の保存）に「6 枚の途中の保存は絵の目印が合わず、その面の最初から」を足す。
- 課題 AM-25（はなばたけが難しい）に今回の直しを書き、状態は担当の結果を見て PM が決める。

### 担当 E（Sonnet）：版
- `common/version.js`（version と date）と `sw.js` の `CACHE_VERSION` を一緒に上げる（v92 → v93、日付は公開する日）。ファイルの追加・改名は無いので `APP_FILES` は変えない。

### 担当 F（Haiku）：テストを流す・コミット・公開
- 書いた命令のほかの道具は使わない。PM の確認（Opus）とレビュー（技術・UX の 2 つ。直しだけの版）のあと。

## 4. 流すテスト
1. 関門 G1（B のあと）：`ONLY=AL2,AL17,AL29,AL34 node tests/run.mjs smoke` → `ONLY=AL29 node tests/run.mjs full`。
2. 変異：`ONLY` は無し。`node tests/mutants/mutate.mjs both` を **MA144 と、絵の並び・地図に関わる MA116** だけに絞って流す（mutate.mjs の絞り方 `M=MA144,MA116`）。中身の仕組み（logic.js）は変えないので、ほかの変異は流さない。
3. 公開の条件：Chromium smoke・full、WebKit smoke（`HEADED=1 BROWSER=webkit WORKERS=1 xvfb-run -a`）。

## 5. 影響（洗い出し）
- **1〜250 面を変えない守り（AL29）**：6 面が変わるので §3 C-1 のとおり 6 面だけ新しい表。
- **途中の保存**：`pictureSig` は地図を混ぜるので、6 枚の途中の保存は目印が合わず、その面の最初から（落ちない。AM-18 の仕組みのまま）。`RULE_V` は変えない（決まりは同じ）。保存の形も同じ。ほかの 344 枚の途中の保存は続きから。
- **ちょうせん**：保存（makeChal）も同じ目印なので同じ扱い。ちょうせんの盤も 6 面は変わる（AL29 full の新しい表に入る）。
- **ずかん**：id・名前・季節は同じなので、集めた絵は消えない。絵の見た目だけ新しくなる。
- **ヒント・数える仕組み（count-worker）**：盤から毎回数えるので変更なし。覚え（memo）は保存しない。
- **くり返しの面（351 面から）**：この 6 枚が選ばれたときも新しい絵になる。
- **sw.js**：ファイルは同じ。`CACHE_VERSION` だけ上げる。
- **ほかのゲーム**：横展開は不要（あまいものあつめの絵だけの話）。

## 6. PM に決めてほしい所
1. **難しさの目安**：ユーザーの決まりは「ぽつん 200 以下」で、6 枚とも 100 以下になる。ただし 126・176・58・188 面は、ぽつんを減らしても ゆるい 0〜2/40 のまま（102 面は 10・117 面は 18 に下がった）。「200 以下」で止めるか、目安（ゆるい 6/40 以上）まで花をもっと減らすか。おすすめ：A3〜A6 は 1 回だけ花の列のまとめを試し、届かなければ「200 以下」で公開して、課題表に残す。
2. **188 面の見た目**：自動の直しだと くきのある花が崩れる。A6 は くきの花を残す手直しをする（その分ぽつんは試作より多いが 200 以下には入る見込み）。
