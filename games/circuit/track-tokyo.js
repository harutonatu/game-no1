// 東京・都心環状線（内回り）：実際の線形（tokyo-data.js。© OpenStreetMap contributors）から作るコース。左回りの一方通行・2 車線
import {buildTrack} from './track.js';
import {road,length,sections} from './tokyo-data.js';
export const GROUND=0;            // 街の地面の高さ m
export const REAL_LENGTH=length;  // 地図の上の 1 周 m
const WIDTH=9,cp=[];for(let i=0;i<road.length;i+=3)cp.push([road[i]/10,road[i+1]/10,road[i+2]/10,WIDTH]);
// 名所（s の近く。案内の標識・場所の表示に使う）[名前, x, z]
const at=(name,m)=>{const i=Math.floor(m/6%(road.length/3))*3;return[name,road[i]/10,road[i+1]/10];};
export const PLACES=[['銀座',600],['京橋',1250],['江戸橋',1700],['日本橋',2150],['神田橋',2950],['竹橋',3700],['北の丸',4350],['千鳥ヶ淵',5000],['三宅坂',5900],['霞が関',6650],['谷町',7900],['飯倉',9150],['芝公園',10300],['浜崎橋',11350],['汐留',12500]].map(p=>at(...p));
export const track=buildTrack({id:'tokyo',name:'東京・都心環状線',cp,step:6,blur:[1,1,12,2],bar:1.1,start:[road[0]/10,road[1]/10],natural:()=>GROUND,city:true,sections});
