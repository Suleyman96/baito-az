/**
 * Runs in <head>. A form sent before the page's scripts have started waits in React's list (form, button, content)
 * until they have, see useFormAction. Pressing the button again would add it once more, so that is stopped here.
 * aria-busy dims the button meanwhile (globals.css).
 *
 * Pictures chosen this early (data-early-files) are not in the form yet: only ImagesField can put them there. Such a
 * form is held (data-held) and sent by ImagesField when they have arrived, never without them.
 */
export const EARLY_FORMS_SCRIPT = `(function(){
function waits(form){var list=document.$$reactFormReplay;return !!list&&list.indexOf(form)>=0}
addEventListener("submit",function(e){
var form=e.target;
var early=form.querySelector("[data-early-files]");
if(early&&early.files.length){e.preventDefault();e.stopImmediatePropagation();form.setAttribute("data-held","");form.setAttribute("aria-busy","true");return}
if(waits(form)){e.preventDefault();e.stopImmediatePropagation();return}
setTimeout(function(){
if(!waits(form))return;
form.setAttribute("aria-busy","true");
var timer=setInterval(function(){if(!waits(form)){clearInterval(timer);form.removeAttribute("aria-busy")}},100)
})
},true)})()`;
