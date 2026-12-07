# あまいものあつめ 251〜350 面：組み立て表と分担（計画書 [../amai-more3.md](../amai-more3.md) §2.3・§4 の段 2b）

- 作成：2026-12-07（表と分担の担当・Opus）。絵はまだ描いていない（見本 3 枚だけ描いてある）。
- ユーザーの言葉（そのまま）：「100面たします　それ以外はおすすめで」「ひよこは煙草を吸っているように見えます。いっそのことタバコを吸っている様子にしてください。（ひよこのみタバコを吸ってもよいことにします）　ふるまいを１つ増やしましょう。」「はい、そのまま進めて」「よい」「完成したら公開してください」
- 表：`combos/F.md`（見本 3 枚。直さない）と `combos/G.md`〜`combos/P.md`（97 枚。1 組 1 ファイル）。合わせて 100 枚。
- compose.py の名前の表に 3 場所・3 動物・4 ふるまいを足した（名前の行だけ）。

## 1. 決め方

- どの絵も 新しい動物（ひよこ・かめ・ひつじ）・新しい場所（はたけ・すいぞくかん・もみじの やま）・新しいふるまい（しゃぼんだまを ふく・たいこを たたく・なわとびを する・タバコを すう）のどれか 1 つ以上をふくむ。
- 部品は計画書 §2.3 の形：**動物 × ふるまいの部品 42 個 × 2 枚 ＝ 84 枚**（① 新しい 3 匹 × 新しい行動 9：ひよこは しゃぼんだま の代わりに タバコ ② 新しい 3 匹 × 前の 8 行動 24 ③ 前の 9 匹 × 新しい行動 9）＋**今ある部品を新しい場所で 16 枚**。
- **タバコを すう は ひよこ だけ**（2 枚：はたけ〔見本〕・ほしぞら）。**ひよこ × しゃぼんだま は作らない**（ストローが タバコに見えたため。`parts/hiyoko_shabondama.py`・`out/hiyokohatakeshabondama.*` は見本の前の版で、表に無い。消すかどうかは PM が決める）。子どもの多い場所（ゆうえんち）・中の場所（だいどころ・すいぞくかん）では タバコを すわせない。
- 外した組み合わせ：すいぞくかん × じてんしゃ・なわとび・ボール・ねむる・タバコ／ほしぞら × しゃぼんだま／だいどころ × じてんしゃ・ボール・なわとび・タバコ／ゆきやま × ねむる／ゆうえんち × タバコ。
- 同じ部品の 2 枚（3 枚目以上も）：場所を変え、向き（ぎゃく）・置く位置（x）・背景ぎゃく のうち 2 つ以上を、前の表（A〜F.md）の使い方もふくめて変えた。
- 今ある 250 枚（order.txt）の id と重ならない。100 枚の id も重ならない。
- 置き方は仮（x と向きは決まりを満たす 1 案。sky=・ground= は体の色と背景の色が同じになる所だけ仮に書いた：ひよこ・かめ〔Y〕は すなや ゆかが Y の場所で ground=C、ひつじ〔W〕は だいどころ sky=S・ゆきやま ground=S など）。絵の担当が PNG を見て合わせる。
- 面の列も仮：段 3 で order.js が決める。今の面の数は、250 面（nekohanabatakeodoru）からの続きで見本 3 枚を 251〜253 面に置いたあと、並べ方の決まり（どの連続 4 面にも同じ行動 1 回まで・どの連続 6 面にも同じ動物・同じ場所 2 回まで）を全部守って 254〜350 面に並べられた 1 つの並び（深さ優先で探してすぐ見つかった）。並べられることの確かめとして残す。

## 2. 数え（100 枚）

| 区分 | 枚数 |
|---|---|
| 新しい動物 | ひよこ 22・かめ 22・ひつじ 22（合わせて 66） |
| 前の動物 | ねこ 4・くま 4・ぞう 4・ぶた 4・かえる 4・ぱんだ 4・ぺんぎん 4・うさぎ 3・いぬ 3（合わせて 34） |
| 新しい場所 | はたけ 18・すいぞくかん 18・もみじの やま 18（合わせて 54。もみじの やま は季節 aki） |
| 前の場所 | ゆうえんち 6・うみべ 6・もり 6・ほしぞら 5・こうえん 5・はなばたけ 5・まち 5・だいどころ 4・ゆきやま 4（合わせて 46） |
| 新しいふるまい | なわとびを する 12・たいこを たたく 12・しゃぼんだまを ふく 10・タバコを すう 2（合わせて 36） |
| 前のふるまい | ほんを よむ 10・うたう 10・おやつを たべる 8・おえかきを する 8・ボールで あそぶ 7・ねむる 7・おどる 7・じてんしゃに のる 7（合わせて 64） |

- 新しい 3 匹 × 新しい 3 か所：1 匹 1 か所 2〜5 枚（かめ×すいぞくかん 5・ひよこ×はたけ 4・ひつじ×もみじの やま 4・ひつじ×はたけ 4・ほかは 2〜3）。残りは前の 9 か所。

## 3. 共通で使う部品（もうある。どの組も直さない）

- 体：`hiyoko.py`・`kame.py`・`hitsuji.py`（と前の 9 匹の体）。背景：`bg_hatake.py`・`bg_suizokukan.py`・`bg_momiji.py`（と前の 9 か所）。小物：`shabondama.py`・`nawatobi.py`・`taiko.py`・`tabako.py`（と `hon.py`・`maiku.py`・`jitensha.py`）。
- 見本の動物 × ふるまい：`hiyoko_tabako.py`（組 G が 2 枚目に使う）・`kame_taiko.py`（組 I）・`hitsuji_nawatobi.py`（組 K）。
- 前の 42 個の動物 × ふるまい（組 M・O・P が新しい場所で使う）。
- 共通の部品を直したいときは、直さずに PM に報告する（README.md §1 と同じ。形を変えたいときは自分のファイルに写して別の名前で使う）。
- **組どうしの作る順の依存は無い**（どの組も、自分で作る部品と、もうある部品だけで描ける）。組 P は新しい部品が 0 個（置き方を合わせて組み立て・確かめるだけ）。

## 4. 新しく描く部品（39 個。どれも作る組は 1 つ）

| 動物 | 作る部品（組） |
|---|---|
| ひよこ（10） | nawatobi・taiko・oyatsu・booru（G）／nemuru・oekaki・odoru・hon・utau（H）／jitensha（I） |
| かめ（10） | shabondama・nawatobi・oyatsu（I）／booru・nemuru・oekaki・odoru・hon（J）／utau・jitensha（K） |
| ひつじ（10） | shabondama・taiko（K）／oyatsu・booru・nemuru・oekaki・odoru（L）／hon・utau・jitensha（M） |
| 前の 9 匹（9） | neko_shabondama・zou_shabondama・buta_shabondama・usagi_nawatobi・inu_nawatobi（N）／kaeru_nawatobi・kuma_taiko・panda_taiko・pengin_taiko（O） |

ファイル名は `parts/<動物>_<ふるまい>.py`。

## 5. 組ごとの分担（10 組・1 組 10 枚まで）

### 組 G（ひよこ 1）：9 枚・新しい部品 4 個

- 表：`combos/G.md`（この組だけが編集する）
- 絵の id：`hiyokohoshizoratabako`・`hiyokokouennawatobi`・`hiyokomomijinawatobi`・`hiyokomomijitaiko`・`hiyokoyuuenchitaiko`・`hiyokohatakeoyatsu`・`hiyokodaidokorooyatsu`・`hiyokoumibebooru`・`hiyokokouenbooru`
- この組だけが作る部品：`parts/hiyoko_nawatobi.py`・`parts/hiyoko_taiko.py`・`parts/hiyoko_oyatsu.py`・`parts/hiyoko_booru.py`
- 使う今ある部品（直さない）：`hiyoko_tabako.py`・体・背景・小物（下の「共通で使う部品」）

### 組 H（ひよこ 2）：10 枚・新しい部品 5 個

- 表：`combos/H.md`（この組だけが編集する）
- 絵の id：`hiyokohatakenemuru`・`hiyokomorinemuru`・`hiyokosuizokukanoekaki`・`hiyokohanabatakeoekaki`・`hiyokomomijiodoru`・`hiyokomachiodoru`・`hiyokosuizokukanhon`・`hiyokoyukiyamahon`・`hiyokosuizokukanutau`・`hiyokohoshizorautau`
- この組だけが作る部品：`parts/hiyoko_nemuru.py`・`parts/hiyoko_oekaki.py`・`parts/hiyoko_odoru.py`・`parts/hiyoko_hon.py`・`parts/hiyoko_utau.py`
- 使う今ある部品（直さない）：体・背景・小物（下の「共通で使う部品」）

### 組 I（ひよこ 3・かめ 1）：9 枚・新しい部品 4 個

- 表：`combos/I.md`（この組だけが編集する）
- 絵の id：`hiyokohatakejitensha`・`hiyokomachijitensha`・`kamemachitaiko`・`kamesuizokukanshabondama`・`kameumibeshabondama`・`kamehatakenawatobi`・`kamekouennawatobi`・`kamesuizokukanoyatsu`・`kamedaidokorooyatsu`
- この組だけが作る部品：`parts/hiyoko_jitensha.py`・`parts/kame_shabondama.py`・`parts/kame_nawatobi.py`・`parts/kame_oyatsu.py`
- 使う今ある部品（直さない）：`kame_taiko.py`・体・背景・小物（下の「共通で使う部品」）

### 組 J（かめ 2）：10 枚・新しい部品 5 個

- 表：`combos/J.md`（この組だけが編集する）
- 絵の id：`kamehatakebooru`・`kameyuuenchibooru`・`kamemomijinemuru`・`kameumibenemuru`・`kamemomijioekaki`・`kamehanabatakeoekaki`・`kamemomijiodoru`・`kameyuuenchiodoru`・`kamesuizokukanhon`・`kamemorihon`
- この組だけが作る部品：`parts/kame_booru.py`・`parts/kame_nemuru.py`・`parts/kame_oekaki.py`・`parts/kame_odoru.py`・`parts/kame_hon.py`
- 使う今ある部品（直さない）：体・背景・小物（下の「共通で使う部品」）

### 組 K（かめ 3・ひつじ 1）：9 枚・新しい部品 4 個

- 表：`combos/K.md`（この組だけが編集する）
- 絵の id：`kamesuizokukanutau`・`kamehoshizorautau`・`kamekouenjitensha`・`kamehanabatakejitensha`・`hitsujiumibenawatobi`・`hitsujisuizokukanshabondama`・`hitsujihanabatakeshabondama`・`hitsujihataketaiko`・`hitsujimoritaiko`
- この組だけが作る部品：`parts/kame_utau.py`・`parts/kame_jitensha.py`・`parts/hitsuji_shabondama.py`・`parts/hitsuji_taiko.py`
- 使う今ある部品（直さない）：`hitsuji_nawatobi.py`・体・背景・小物（下の「共通で使う部品」）

### 組 L（ひつじ 2）：10 枚・新しい部品 5 個

- 表：`combos/L.md`（この組だけが編集する）
- 絵の id：`hitsujidaidokorooyatsu`・`hitsujihoshizoraoyatsu`・`hitsujimomijibooru`・`hitsujiyukiyamabooru`・`hitsujihatakenemuru`・`hitsujihoshizoranemuru`・`hitsujisuizokukanoekaki`・`hitsujimorioekaki`・`hitsujihatakeodoru`・`hitsujidaidokoroodoru`
- この組だけが作る部品：`parts/hitsuji_oyatsu.py`・`parts/hitsuji_booru.py`・`parts/hitsuji_nemuru.py`・`parts/hitsuji_oekaki.py`・`parts/hitsuji_odoru.py`
- 使う今ある部品（直さない）：体・背景・小物（下の「共通で使う部品」）

### 組 M（ひつじ 3・今ある部品で新しい場所 1）：10 枚・新しい部品 3 個

- 表：`combos/M.md`（この組だけが編集する）
- 絵の id：`hitsujimomijihon`・`hitsujiumibehon`・`hitsujimomijiutau`・`hitsujimachiutau`・`hitsujihatakejitensha`・`hitsujiyuuenchijitensha`・`nekosuizokukanhon`・`kumasuizokukanutau`・`usagihatakeutau`・`inumomijihon`
- この組だけが作る部品：`parts/hitsuji_hon.py`・`parts/hitsuji_utau.py`・`parts/hitsuji_jitensha.py`
- 使う今ある部品（直さない）：`neko_hon.py`・`kuma_utau.py`・`usagi_utau.py`・`inu_hon.py`・体・背景・小物（下の「共通で使う部品」）

### 組 N（今の動物 × しゃぼんだま・なわとび）：10 枚・新しい部品 5 個

- 表：`combos/N.md`（この組だけが編集する）
- 絵の id：`nekosuizokukanshabondama`・`nekokouenshabondama`・`zoumomijishabondama`・`zouumibeshabondama`・`butahatakeshabondama`・`butayuuenchishabondama`・`usagimomijinawatobi`・`usagihanabatakenawatobi`・`inuhatakenawatobi`・`inumachinawatobi`
- この組だけが作る部品：`parts/neko_shabondama.py`・`parts/zou_shabondama.py`・`parts/buta_shabondama.py`・`parts/usagi_nawatobi.py`・`parts/inu_nawatobi.py`
- 使う今ある部品（直さない）：体・背景・小物（下の「共通で使う部品」）

### 組 O（今の動物 × なわとび・たいこ・今ある部品で新しい場所 2）：10 枚・新しい部品 4 個

- 表：`combos/O.md`（この組だけが編集する）
- 絵の id：`kaeruhatakenawatobi`・`kaerumorinawatobi`・`kumamoritaiko`・`kumayuuenchitaiko`・`pandamomijitaiko`・`pandayukiyamataiko`・`penginsuizokukantaiko`・`penginyukiyamataiko`・`pandahatakejitensha`・`zoumomijiodoru`
- この組だけが作る部品：`parts/kaeru_nawatobi.py`・`parts/kuma_taiko.py`・`parts/panda_taiko.py`・`parts/pengin_taiko.py`
- 使う今ある部品（直さない）：`panda_jitensha.py`・`zou_odoru.py`・体・背景・小物（下の「共通で使う部品」）

### 組 P（今ある部品で新しい場所 3）：10 枚・新しい部品 0 個

- 表：`combos/P.md`（この組だけが編集する）
- 絵の id：`penginsuizokukanoekaki`・`zousuizokukanoyatsu`・`kaerusuizokukanoekaki`・`butasuizokukanhon`・`butahatakeoyatsu`・`kaeruhatakebooru`・`penginhatakenemuru`・`pandamomijiutau`・`kumamomijihon`・`nekomomijiutau`
- この組だけが作る部品：なし
- 使う今ある部品（直さない）：`pengin_oekaki.py`・`zou_oyatsu.py`・`kaeru_oekaki.py`・`buta_hon.py`・`buta_oyatsu.py`・`kaeru_booru.py`・`pengin_nemuru.py`・`panda_utau.py`・`kuma_hon.py`・`neko_utau.py`・体・背景・小物（下の「共通で使う部品」）
## 6. 各組の進め方（README.md §3 と同じ）

1. 自分の部品を描く → `python3 compose.py <id>` で OK と決まり 8 → `node check.js <id>` で合格 → `out/<id>.png`・`-se.png` を目で見る。
2. 置き方（x・ぎゃく・背景ぎゃく・sky=・ground=）を自分の表で直してよい。同じ部品の 2 枚目は、場所を変え、向き・位置・背景ぎゃく のうち 2 つ以上を変える決まりを守る。面・id・名前・季節・場所・動物・ふるまい の列は変えない（変えたいときは PM に報告）。
3. コミットは自分のファイルだけ（`git commit <ファイル>` の形）。ブランチ `feature/amai-more3`。
- 注意：`python3 compose.py`（引数なし）は表の全部を組み立てるので、部品がもうある行（組 G・I・K・M・O・P の、今ある部品を使う絵）の out/ も書き出す。**自分の id を名指しして流す**。
