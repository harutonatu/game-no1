# amai-calm：ぽつんとしたドットの多い 6 面を直す台本

計画書は [../amai-calm.md](../amai-calm.md)。対象は 58・102・117・126・176・188 面
（pandahanabatakebooru・pandahanabatakenemuru・nekohoshizorahon・nekohanabatakebooru・usagihanabatakebooru・kumahanabatakebooru）。
直す先は地図の正（5 枚は `../amai-bg/out/<id>.txt`、117 面は `../amai-parts/out/nekohoshizorahon.txt`）。
そのあと `node ../amai-redraw/build.js` で pictures-d.js・pictures-e.js を書き出す（pictures-*.js は手で直さない）。

## 注意（大事）
`amai-bg/bg.py`・`amai-parts/compose.py` を流し直すと、6 枚の out は直す前に戻る。流し直したら、下の手順でもう一度 calm を流すこと。
台本はリポジトリのどこから流してもよい（パスはこのフォルダ基準）。試しの出力は docs の外（/tmp など）へ書くとよい。

## 手順（1 枚ずつ。`<id>` は上の id）
1. 主役の印（マスク）を作る。`M`＝主役・小物・かげ、`o`＝場所の物、`b`＝背景の模様、`.`＝bg.py がうめた所（変えてよいのは `b` と `.` だけ）。
   - 5 枚：`python3 mask_more2.py <id> <id>-mask.txt`（`../amai-more2/<id>.py` を流して、元の絵と一致するか確かめる）
   - 117 面：`python3 mask_parts.py nekohoshizorahon nekohoshizorahon-mask.txt`（`M`＝主役、`s`＝かげ、`.`＝背景。**直す前の out と一致しないと止まる**ので、直したあとの out では流せない。作り直すときは git の元の out に戻して流す）
2. 直す：`node calm2.js <out/<id>.txt> <id>-mask.txt <直した地図の出力先>`（中で calm.js を呼ぶ。出力先は入力と同じでもよい）
   - 手順：黒い点・すじをまわりの色でうめる → 花を 2×2 にそろえる → のこったぽつんを 2 マスの組にする。
   - `calm.js` だけ流すと「花を 2 マスの組にするだけ」の弱い版（`node calm.js <map> <mask> <out> [上限]`）。
3. 確かめる：
   - `node iso.js <map> [mask]` ぽつん（上下左右に同じ色が無いマス）の数（mask を付けると印の中の数も）
   - `node comp.js <map>…` 同じ色のかたまりの数と 3 マス以下の数
   - `python3 sheet.py <out.png> <直す前の地図> <直した地図>` 左右に並べた PNG（Pillow が要る）
   - `node meas.js <作業フォルダ> <id>=<地図>…` games/amai を作業フォルダに写し、絵を差しかえて 40 回ずつ遊ばせる（ゆるい loose・でたらめ rand7・箱の数）。games は書き換えない。
4. 合格：ぽつん 200 以下、主役・場所の物（`M`・`o`・`s`）の変化 0、parsePicture OK・大きさ・角砂糖・色の数が同じ。

## ファイル
| ファイル | 役目 |
|---|---|
| mask_more2.py | 5 枚の印を作る（amai-more2 の元の絵を写しで流す） |
| mask_parts.py | 117 面の印を作る（amai-parts の compose.py と同じ手順） |
| calm2.js | 直す本体（calm.js を中で呼ぶ） |
| calm.js | 花を 2 マスの組にする（弱い版） |
| iso.js / comp.js | ぽつん・かたまりの数 |
| sheet.py | 前後の比べ画像 |
| meas.js | 遊ばせて難しさを測る |
