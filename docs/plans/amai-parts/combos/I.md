# 組み立て表 I（担当 I：ひよこ 3・かめ 1。計画書 docs/plans/amai-more3.md §2.3・分担 [../more3-split.md](../more3-split.md)）

書き方は [../README.md](../README.md) と [../combos.md](../combos.md)。この表は担当 I だけが編集する。
面の列は仮（並べる段 3 で order.js が決める。今の面は、決まりを守って並べられることを確かめた 1 つの並び）。置き方は絵を見て合わせた（2026-12-07。かめの おなか O と 地面が ぶつかる まち・はたけは ground=C、しゃぼんだま・すいかが 場所の物に 重なりすぎない x と 背景ぎゃく）。
新しく作る部品：`hiyoko_jitensha.py`・`kame_shabondama.py`・`kame_nawatobi.py`・`kame_oyatsu.py`。今ある部品を使う：`kame_taiko.py`。

| 面 | 段 | id | 名前 | 季節 | 場所 | 動物 | ふるまい | 置き方 |
|---|---|---|---|---|---|---|---|---|
| 310 | XXL | hiyokohatakejitensha | はたけで ひよこが じてんしゃに のる | "" | はたけ | ひよこ | じてんしゃに のる | x=30 y=46 |
| 300 | XXL | hiyokomachijitensha | まちで ひよこが じてんしゃに のる | "" | まち | ひよこ | じてんしゃに のる | x=34 y=46 ぎゃく 背景ぎゃく |
| 279 | XXL | kamemachitaiko | まちで かめが たいこを たたく | "" | まち | かめ | たいこを たたく | x=34 y=46 ぎゃく 背景ぎゃく ground=C |
| 296 | XXL | kamesuizokukanshabondama | すいぞくかんで かめが しゃぼんだまを ふく | "" | すいぞくかん | かめ | しゃぼんだまを ふく | x=22 y=46 背景ぎゃく |
| 308 | XXL | kameumibeshabondama | うみべで かめが しゃぼんだまを ふく | natsu | うみべ | かめ | しゃぼんだまを ふく | x=40 y=46 ぎゃく 背景ぎゃく ground=C |
| 313 | XXL | kamehatakenawatobi | はたけで かめが なわとびを する | "" | はたけ | かめ | なわとびを する | x=30 y=46 ground=C |
| 321 | XXL | kamekouennawatobi | こうえんで かめが なわとびを する | "" | こうえん | かめ | なわとびを する | x=34 y=46 ぎゃく 背景ぎゃく |
| 339 | XXL | kamesuizokukanoyatsu | すいぞくかんで かめが おやつを たべる | "" | すいぞくかん | かめ | おやつを たべる | x=30 y=46 |
| 335 | XXL | kamedaidokorooyatsu | だいどころで かめが おやつを たべる | "" | だいどころ | かめ | おやつを たべる | x=24 y=46 背景ぎゃく ground=C |
