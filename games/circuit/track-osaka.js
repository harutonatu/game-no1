// 大阪・環状線：実際の線形（osaka-data.js。© OpenStreetMap contributors）から作るコース。高架の自動車専用道・右回りの一方通行
import {buildTrack} from './track.js';
import {road,length} from './osaka-data.js';
export const GROUND=0;            // 街の地面の高さ m
export const REAL_LENGTH=length;  // 地図の上の 1 周 m
const cp=[];for(let i=0;i<road.length;i+=3)cp.push([road[i]/10,road[i+1]/10,road[i+2]/10,14.6]);
// 名所（s の近く。案内の標識・場所の表示に使う）[名前, x, z]
export const PLACES=[['北浜',470,-1900],['中之島',60,-2180],['出入橋',-560,-2180],['土佐堀',-635,-1900],['信濃橋',-600,-900],['四つ橋',-660,-100],['湊町',-690,620],['なんば',-500,980],['大国町',-370,1500],['えびす町',0,2150],['日本橋',430,1750],['道頓堀',545,680],['長堀',570,0],['本町',560,-750],['高麗橋',485,-1400]];
export const track=buildTrack({id:'osaka',name:'大阪・環状線',cp,step:6,blur:[1,1,20,2],bar:1.1,start:[490,-1250],natural:()=>GROUND,city:true});
