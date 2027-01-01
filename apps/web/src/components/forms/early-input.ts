/**
 * Runs in <head>. React sometimes finds that the page does not match what it expected (error 418: a browser extension
 * or a translator changed it, or React is wrong), and then draws all of it anew. What was typed or chosen before the
 * page's scripts had started was lost with the old fields.
 *
 * This remembers the fields changed that early. When one of them is replaced by a new, untouched one, its value is put
 * there, with the events that tell React. Values are read from the old fields, and are kept nowhere else.
 *
 * A field is forgotten soon after React has taken it over, and at once when its form is sent or when it holds files:
 * a form empties its fields when they have been saved, and they must stay empty.
 */
export const EARLY_INPUT_SCRIPT = `(function(){
var early=[],timer,address;
function started(el){for(var k in el)if(k.indexOf("__reactProps$")===0)return true;return false}
function twins(el){
var choice=el.type==="radio"||el.type==="checkbox";
return [].filter.call(document.getElementsByTagName(el.tagName),function(o){
return o.type===el.type&&o.name===el.name&&o.id===el.id&&(!choice||o.value===el.value)})
}
function untouched(el){
if(el.type==="radio"||el.type==="checkbox")return el.checked===el.defaultChecked;
if(el.type==="file")return !el.files.length;
if(el.tagName!=="SELECT")return el.value===el.defaultValue;
var first=[].filter.call(el.options,function(o){return o.defaultSelected})[0]||el.options[0];
return !first||el.value===first.value
}
function tell(el){["input","change"].forEach(function(type){el.dispatchEvent(new Event(type,{bubbles:true}))})}
function putBack(old,el){
if(old.type==="radio"||old.type==="checkbox"){if(el.checked!==old.checked)el.click();return true}
if(old.type==="file"){el.files=old.files;tell(el);return true}
if(old.tagName==="SELECT"){
if(![].some.call(el.options,function(o){return o.value===old.value}))return false;
el.value=old.value
}else Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),"value").set.call(el,old.value);
tell(el);return true
}
function look(){
if(location.href!==address)early=[];
early=early.filter(function(e){
if(e.el.isConnected)return !started(e.el)||e.el.type!=="file"&&++e.calm<20;
var el=twins(e.el)[e.at];
if(el&&!started(el))return true;
if(el&&(!untouched(el)||putBack(e.el,el)))return false;
return ++e.tries<100
});
if(!early.length){clearInterval(timer);timer=0}
}
addEventListener("submit",function(event){early=early.filter(function(e){return e.el.form!==event.target||!started(e.el)})},true);
addEventListener("input",function(event){
var el=event.target;
if(!/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)||started(el)||early.some(function(e){return e.el===el}))return;
address=location.href;
early.push({el:el,at:twins(el).indexOf(el),calm:0,tries:0});
if(!timer)timer=setInterval(look,50)
},true)})()`;
