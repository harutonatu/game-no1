# 大阪・環状線と「環状バトル」の約束（v106）

`docs/circuit-contract.md` の追加分。決定の正はこのファイル。

## 0. 決定

| # | 決めたこと | 元 |
|---|---|---|
| B1 | 道は実際の地図から作る。まず大阪・環状線 1 本（約 10.3km・右回り）。東京・一般道は後の版 | ユーザー「本物そっくりに」「すすめて、公開までお願い」2026-12-26 |
| B2 | いっしょに走る相手は 1〜2 台 | ユーザー「ライバル車は1台または二台に」 |
| B3 | 離すほど相手の気力が減り、0 で勝ち。賞金で車を強くする | ユーザーの希望 |
| B4 | 実在の車名・形・エンブレム、昔のゲームの名前・人物・画面・言い回し（SP など）は使わない。車も通り名もオリジナル | 権利のため |
| B5 | 画面に「© OpenStreetMap contributors」を出す（大阪を選ぶ画面・街を走る前の画面・リンク https://www.openstreetmap.org/copyright ） | 地図の使用条件 ODbL |
| B6 | 広告・課金・時間で急かす仕掛けは無し。負けても賞金は減らない（少しもらえる） | CLAUDE.md |
| B7 | 蒼岬サーキットと 3 つの遊び（レース・タイムアタック・フリー走行）は残す。大阪でも選べる | |
| B8 | はじめに「実際の道路では交通ルールを守ってください」を 1 回出す | |
| B9 | 通り名は会社・宗教・人種・性をからかわない | |

## 1. コース

- `track-osaka.js`：`track`（`track.js` の T と同じ形。`T.id==='osaka'`・`T.city===true`・トンネルも橋も無し）、`PLACES`（[名前,x,z]）、`GROUND`（街の地面の高さ 0）。
- `osaka-data.js`：自動で作った物。`road` `buildings` `water` `highways` `streets`（形はファイルの説明）。**手で直さない**。
- 路面の高さは約 11〜13m（高架）、幅 14.6m（4 車線・一方通行・右回り）、壁は中心から 8.4m。
- 場面の中の大きさ：約 1.3km × 4.5km。遠くの高いビルは 1.3km 先まで。

## 2. 街の描画 `city.js`（`city-*.js` に分けてよい）

`createCity(W)` → `{H, lamps, tunV(i), update(dt,cam,t,cur), setEnv(cur), setLights(n), nearLamps(cam,k,tv), dispose(), spots?}`。`world.js` が `T.city` のとき、`makeHeight/createGround/bakeLightMap/createProps/createPlants` の代わりに呼ぶ。`W` は今と同じ物。

## 3. ロジック（three.js に依存しない）

### `rivals.js`
`RIVALS=[{id,name(通り名),yomi,car(CARS の id),color,area,rank:1..5,skill:0..1,tune:{…§3 と同じ},spirit(気力の量 80〜200),prize(円),traits:{straight,corner,nerve}(−1..1),line:{meet,win,lose}(相手のせりふ。win=相手が勝ったとき),bio,partner?(いっしょに出る相棒の id),boss?}]`

### `garage.js`
```
PARTS=[{id:'engine'|'turbo'|'tire'|'brake'|'weight'|'aero'|'gear', name, desc, max:5, price(level)→円}]   // level=次の段
newCareer() → {v:1,money,car:'ls'…,owned:{<carId>:{color,tune:{engine:0,…}}},beaten:{<rivalId>:回数},stats:{win,lose,dist}}
loadCareer(raw) → 正しい career（壊れていたら直せる所は直し、だめなら newCareer）
CAR_PRICE={<carId>:円}
tuneSpec(spec,tune) → 新しい spec（元は変えない）
power(spec) → {speed,accel,corner,brake}（0..100 の目安。画面の棒用）
buyPart(career,partId) / buyCar(career,carId,color) / selectCar(career,carId) → {ok,reason?}（career を書き換える）
nextRivals(career) → [{rival,locked,beaten,isNew}]（画面の一覧用。rank は前の rank を何人か倒すと開く）
settle(career,{win,rivals:[id…],lead,time}) → {prize,bonus,total,first,unlocked:[rivalId…]}
```
保存キー：`circuit.career`（中身は career）。

### `battle.js`
```
createBattle({track, race, rivals:[rival…], seed}) → B      // race は createRace({mode:'free'}) で作った物。cars[0]=自分、[1..]=相手
B.phase:'cruise'|'ready'|'battle'|'win'|'lose'|'end'
B.step(dt, {passing:bool})      // race.step のあとに毎回呼ぶ
B.me={spirit,max}  B.foes=[{spirit,max,out,gap(m。+=相手が前),rival}]  B.events=[{type,…}]（次の step で消える）
B.lead（いま自分が前にいる距離 m。− は後ろ）  B.time  B.canPass（パッシングが届く相手の番号 or −1）
events: canpass{foe} passing{foe} ready go{} drain{who} foeout{foe} win lose hit{who}
```
流れ：相手は 90〜110km/h で流している → 後ろ 60m 以内に近づくと［パッシング］が使える → 申し込むと 3 つ数えて勝負（そのとき両方の間合いを詰めて公平に） → 前にいるほうの差が開くほど、後ろの気力が減る。壁に当たると自分の気力が減る → 0 になったら負け。2 台のときは両方を 0 にしたら勝ち。離れすぎたら自動で決着する速さで減る（だらだら続かない）。

## 4. 画面 `ui-battle.js`

`createBattleUI({ui,root,cars,colors,rivals,garage,onAction})`。画面の名前：`battle`（相手を選ぶ・走りに行く）/ `garage`（車・部品）/ `battleResult`。HUD：`hud.show(b)`・`hud.update({me,foes,lead,phase,canPass,place,speed…})`。
合図 `onAction(type,data)`：`battleStart {rivals:[id…],time,weather}` / `battleAgain` / `career {career}`（変わったので保存する）。
`ui.js` 側：ホームに［環状バトル］、設定の画面にコースの選び（`course:'aomisaki'|'osaka'`）、記録はコースごと（記録の `course`。無い古い記録は `aomisaki`）。

## 5. 車（足す 2 台）

`dr`＝90 年代の大きな直線番長（FR・ターボ・重い）、`tg`＝峠の軽い FR。どちらも名前・形はオリジナル。

## 6. 作ってから決めたこと（上と違うときはこちらが正）

- `RIVALS` に `pace`（初めの車を 1 とした速さ）。`battle.js` が相手の本気度をこの速さに合わせる。
- `nextRivals` は 2 人組を 1 行で返す（`partner` に相棒）。段は前の段を 2 組倒すと開く（段 5 は段 4 の 2 組とも）。
- `drain` / `hit` の `who` は `'me'` か `'foe'`（`foe`＝番号）。
- `B.count`（0＝並んでいる途中、3・2・1）・`B.winner`・`B.dist`・`battleCars()`・`carOf()`・`mySpec()`・`START_CAR`（tg）・`ECON`・`BATTLE`（釣り合いの数の表）。
- `ready` の間、自分は約 120km/h より上へ伸びない（公平に並ぶため）。壁だけでは負けない（気力 1 が残る）。240 秒で必ず決着。
- `settle` は画面側の `bui.finish` が 1 回だけ呼ぶ。main では呼ばない。

### 接戦の作り（ユーザー「相手をぶっちぎったときに、相手の気力ゲージが減る」を、駆け引きのある勝負にするため）

- 「勝負！」のとき、相手は 22m（2 人目は 32m）前。`BATTLE.gap0`。
- **追いつ追われつ**（勝負の間だけ、相手だけ）：12m より離された相手はねばり、大きく前に出た相手はゆるむ。前を走る相手は 50m より先へ自分から離さない。抜かれた相手は、少し待つ → 仕掛ける（最長 12 秒）→ 息をつく（8 秒）をくり返す。プレイヤーの車の速さは変えない。
- **あおり**：すぐ後ろ 2〜25m に付かれた車の気力が毎秒 1.6 減る（自分にも相手にも同じ規則。相手は `traits.nerve` で ×0.4〜1.24）。`pressRate(距離, nerve)`。
- 手加減：段 1・2 では自分の気力の減りが 0.7・0.85 倍。同じ相手に続けて負けると、1 回ごとに相手が 1.2% 遅くなる（8 回まで。勝てば戻る）。`career.lost`。画面には出さない。
- `RIVALS` に `quirk`（癖。効き方は `battle.js` の `drive`）・`hint`（攻略のヒント。`bio` の最後にも足す）・`line.passed`（はじめて抜かれた）・`line.half`（気力が半分を切った）。
- `B.events` に `say{foe,text}`（同じせりふは 1 勝負に 1 回）。`B.best`（いちばん離した m）・`B.swaps`（順位の入れ替わり）。
- `settle` に `foeLeft`（残った相手の気力の合計）。負けの賞金は 15〜25%（けずったほど多い）。戻り値に `record`（自己最短なら `{time,old}`）と `best`。`career.best[相手の id]`＝勝った時間の最短（秒。2 人組は先頭の id）。`best`・`lost` の無い古い保存もそのまま読める。
- 値段：車は tg 90 万・ls 330 万・tc 500 万・dr 880 万・gt 960 万・mr 1800 万。力の小さい車ほど部品の伸びしろが大きい（初めの車を育て切れば主と五分）。
- `ai.js` は `ctx.ctl.pace`（速さの目標の倍率）を読む。`ctl` の無い走り（ふつうのレース）は変わらない。
- 目安（五分の強さの車で。テスト NB10）：抜き返し 4 割以上・負けのうち相手の残り 35% 以下が 25% 以上・勝ちのうち自分の残り 70% 以下が 3 割以上・まんなかの時間 40〜130 秒。相手の `pace` を変えたら NB10 の `LEVEL` も合わせる。

## 7. 東京・都心環状線（v107）
ユーザー「首都高や大阪環状線など…距離やカーブなど本物そっくりに」「そのまま公開まで進めて」（2026-12-26）。

### 7.1 決定
- C1. コース id は `tokyo`。**内回り**（左回り）の一方通行・2 車線（道幅 9m）・縮尺 1:1・13.8km（地図の線の長さ）。対向車線（外回り）は右側に見えるだけで、入れない。
- C2. トンネル（千代田・霞が関・汐留）、掘割（築地川の跡）、高架（日本橋川の上・芝公園・一ノ橋）、皇居のお堀と緑地は、地図のとおりの場所に置く。高さは見た目に合わせた値。
- C3. 相手は**東京の走り屋**を別に 10 組前後。段（1〜5）は大阪と東京で**別々に**進む。どちらも最初から選べる。お金・車・部品は共通。東京は大阪より少し手ごわく、賞金も少し多い。大阪の決まりと数字は変えない。
- C4. 名前・人物・せりふは全部オリジナル。実在の会社・店・人・車・既存のゲームを使わない。地名は使ってよい。実在の塔や建物は、名前を出さず、似た別物の形で置く。交通事故や実在の人をからかう言葉は使わない。
- C5. 「© OpenStreetMap contributors」を大阪と同じ所に出す。

### 7.2 データと約束
- `tokyo-data.js`：`road`（6m ごと [x,z,y] dm）・`length`・`sections`（[種類 0 高架 1 掘割 2 トンネル, はじめの点, 点の数]）・`oppo`（対向車線の中心までの横の距離 dm、走る向きの右）・`greens`（緑地）・ほかは大阪と同じ形。
- `track.kind[i]`（0/1/2）・`track.inTunnel(i)`。`track.places`＝地名。
- `createCity(W, D)`：D＝コースのデータ＋`PLACES`・`GROUND`・`style:'osaka'|'tokyo'`。`sections` などの無いコース（大阪）は今までと同じ絵になる。
- 相手：`RIVALS` の各人に `city:'osaka'|'tokyo'`。`cityOf(id)`・`TEAMS_OF(city)`。段は `career.rank`（大阪）と `career.rankT`（東京）相当。保存の古い形（v106）を読めて、何も失わない。
- main への `battleStart` には `course`＝相手の `city` を入れる。

### 7.3 東京の走り屋（作ってから決めたこと。上と違うときはこちらが正）
- 10 組 12 人（段 1 から 3・2・2・2・1 組）。大阪は笑いのある大阪弁、東京は気取った標準語と、都会のせつなさ・仕事のつらさのおかしみ。「終電なき反逆者」は、大阪の「終電なき孤狼」とかぶるので「始発を待たぬ反逆者」にした。
- `rivals.js`：`cityOf(id)`（無い id は大阪）・`teamsOf(city='osaka')`・`MERGES`（東京の合流の s m）。`RIVALS`・`TEAMS` は両方の都市。
- `garage.js`：`rankOpen(career,rank,city='osaka')`・`nextRivals(career,city='osaka')`・`isHard(career,rival)`。段は保存せず、`career.beaten` から都市ごとに数える（`career.rankT` は作らない）。**保存の形は v106 と同じ**。ただし v106 の画面が新しい保存を読んで書き直すと、東京の相手を倒した記録は消える（知らない id を捨てるため。お金・車・大阪の記録は残る）。
- `settle` の `unlocked` は、倒した相手の都市の段だけ開く。
- **本気**：大阪の主（nushi）を倒した人には、東京の相手が速くなり、車も育つ（`BATTLE.hard`・`hardTune`）。`nextRivals` の `hard` が true。賞金は同じ。
- 新しい癖 12 種：stamp 抜かれて 6 秒動けない・climb 上りで弱い・burn 気力が減ると弱い・exit カーブの出口で伸びる・overtime / clock 45 秒で強くなる / 弱くなる・tunnel トンネルで速い・flag 5 秒ふさいで 5 秒あける・echo 15m 以内で速い・merge 合流の手前で強い・proxy 相棒がいる間だけ強い・throne トンネルと合流で強い。
- せまい道（幅 11m 未満）の勝負だけ：後ろに付かれた相手は片側へ寄って列をあける（flag は別）・仕掛けるときは詰めて抜きに来る・追いつ追われつはカーブの速さで効かせる（`cornerK`）・壁の減りは 0.65 倍（`hitNarrow`）。大阪の勝負は 1 ミリ秒も変わらない。
- 五分の強さ（初めの車。テスト NB13 の `LEVEL_T`）：pace を変えたら合わせる。
- 街の絵のファイル：`city.js`（まとめ）・`city-osaka.js`・`city-tokyo.js`（コースごとの決めごと）・`city-tunnel.js`（トンネル）・`city-green.js`（緑地）。トンネルの中は雨と映り込みを消し、口から 330m より奥では外の街を描かない。
