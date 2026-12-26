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
