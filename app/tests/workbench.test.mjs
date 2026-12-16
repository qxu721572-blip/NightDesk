import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readTextFile,matchRule} from '../public/scripts.mjs';
import {Radio} from '../public/core.mjs';
import {characters,scenes,SAMPLE} from '../public/packs.mjs';
import {LocalText,LocalVoice} from '../public/providers.mjs';

test('File imports distinguish text, timed announcements and inactive keyword rules',()=>{
 const text=readTextFile('\uFEFF转过身，又是一条小路。\r\n雨停了。\r\n',false,'bridge');
 assert.deepEqual(text.bridge,['转过身，又是一条小路。','雨停了。']);
 const lines=readTextFile('分类,话术\n欢迎语,晚上好，欢迎你来一起听故事。\n回应,谢谢你喜欢这个故事。\n转场,翻过这一页，我们继续。\n结束语,今晚的故事就到这里，晚安。',true,'answer');
 assert.equal(lines.welcome.length,1);assert.equal(lines.end.length,1);assert.equal(lines.rules.length,0);
 const rules=readTextFile('关键词,回复,优先级\n"星星, 星空",今晚的星光很安静。,20\n海风 / 大海,一起听听远处的海浪吧。,8',true,'answer').rules;
 assert.equal(rules.length,2);
 assert.equal(matchRule(rules,'我喜欢星空','cross-01@douyin'),null);
 rules[0].on=true;rules[0].room='cross-02@bilibili';
 assert.equal(matchRule(rules,'我喜欢星空','cross-01@douyin'),null);
 assert.equal(matchRule(rules,'我喜欢星空','cross-02@bilibili').priority,20)
});
test('Malformed, oversized, unsafe or empty lines are rejected before saving',()=>{
 for(const input of ['关键词,回复,优先级\n','"星空,晚安,1','晚安,欢迎,0','海风,好梦,100','晚安,私信,5','晚安,月,5','晚安,月,4,5']){
   assert.throws(()=>readTextFile(input,true,'answer'))
 }
 assert.throws(()=>readTextFile('海'.repeat(33),false,'end'))
});
test('Local rules do not act on negative requests or filtered messages',()=>{
 const rule={on:true,words:'小猫 / 橘猫',room:''};
 for(const msg of ['不要放小猫','别播小猫','不想听小猫','我不喜欢小猫','小猫 加微信','小猫 http://example.invalid'])assert.equal(matchRule([rule],msg,'room-1'),null);
 assert.equal(matchRule([rule],'想听橘猫的故事','room-1'),rule)
});
test('A room never inherits the other room’s group or window baseline',()=>{
 const providers={text:new LocalText(),voice:new LocalVoice(()=>1),staged:true};
 const radio=new Radio({queue:[SAMPLE],actor:characters[0],scene:scenes[0],port:{},providers});
 const a={key:'manual:cross-01@douyin'},b={key:'manual:cross-02@bilibili'},c={key:'panel:cross-01@douyin'};
 const first=radio.receive('晚安',a);
 assert.equal(radio.receive('晚安',a),first);
 assert.notEqual(radio.receive('晚安',b),first);
 assert.notEqual(radio.receive('晚安',c),first);
 assert.equal(first.count,2);assert.equal(radio.groups.length,3)
});
