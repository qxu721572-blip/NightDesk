import test from 'node:test';
import assert from 'node:assert/strict';
import {basicLayers,layer} from '../public/framing.mjs';
import {clipKey,readCuts,shotGeometry} from '../public/shot-plan.mjs';
import {journal,makeSummary} from '../public/broadcast-log.mjs';

test('段落镜头按画幅和录音切分保存，拒绝越界段号和未知镜头',()=>{
 const story={id:'book',clips:[{start:0,duration:10}]};
 const key=clipKey(story,'landscape');
 assert.notEqual(key,clipKey(story,'portrait'));
 story.clips[0].duration=11;
 assert.notEqual(key,clipKey(story,'landscape'));
 assert.deepEqual(readCuts({1:0},1),{1:0});
 for(const bad of [{2:1},{0:1},{1:3},{1:'2'}])assert.throws(()=>readCuts(bad,1))
});

test('临时近景只取几何参数，不改变手动布局、锁定层、标识或商品卡',()=>{
 const items=basicLayers(),preset=basicLayers();
 const opts={items,index:2,paired:true,layout:'landscape',zoom:1};
 const original=structuredClone(items);
 preset[1].scale=.9;preset[1].alpha=.2;preset[4].hidden=true;
 assert.deepEqual(shotGeometry({...opts,preset}).host,{x:.5,y:null,scale:.9});
 assert.deepEqual(items,original);
 items[1].locked=true;
 assert.equal(shotGeometry(opts).host,undefined);
 items[1].locked=false;
 items.push(layer('image','商品图',.82,.5));
 assert.equal(shotGeometry({...opts,product:true}).host,undefined);
 preset[1].x=.82;
 assert.equal(shotGeometry({...opts,preset,product:true}).host,undefined);
 items[1].hidden=true;
 assert.equal(shotGeometry(opts).host,undefined)
});

test('复盘只导出固定事件类别和相对时间，旧记录缺失的统计保持未知',()=>{
 let run,now=100000;
 const log=journal({save:r=>{run=r},now:()=>now,library:()=>[],format:()=>'story'});
 log.event('STORY_START');now+=12000;
 log.event('SHOT_CHANGE',null,false,{reason:'未审核的留言内容'});
 log.event('SHOT_BLOCKED',null,false,{reason:'镜头锁定'});
 log.event('SCENE_TEMPORARY');log.event('SCENE_RETURN');
 log.event('SCENE_ROTATE',null,false,{reason:'manual'});
 const report=makeSummary(run);
 assert.deepEqual(report.镜头统计,{自动切镜:1,手动切镜:1,礼物换景:2,未执行切镜:1});
 assert.equal(report.播出时间线[0].经过秒数,12);
 assert(!JSON.stringify(report).includes('未审核的留言内容'));
 delete run.cues;delete run.automatic;
 assert.equal(makeSummary(run).镜头统计.自动切镜,null);
 assert.equal(makeSummary(run).播出时间线,null)
});
