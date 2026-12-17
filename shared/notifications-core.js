/** Local calendar reminders, no network. Push subscriptions are not enabled by this file. */
(function(g){
 'use strict';
 const stamp=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const clean=(s,max)=>String(s??'').slice(0,max).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'');
 const esc=s=>s.replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/[,;]/g,m=>'\\'+m);
 function fold(line){
   const enc=new TextEncoder();let bytes=0,out='';
   for(const ch of line){const n=enc.encode(ch).length;if(bytes+n>75){out+='\r\n ';bytes=1;}out+=ch;bytes+=n;}
   return out;
 }
 function eventText({title,note='',start,end,leadMinutes=15,uid,now=new Date()}={}){
  const name=clean(title,180).trim(),body=clean(note,2000);
  if(!name||!(start instanceof Date)||!Number.isFinite(+start)||!(now instanceof Date)||!Number.isFinite(+now))throw Error('أدخل اسم التذكير وتاريخًا صالحًا.');
  if(end===undefined)end=new Date(+start+15*60000);
  if(!(end instanceof Date)||!Number.isFinite(+end)||+end<=+start||!Number.isInteger(leadMinutes)||leadMinutes<0||leadMinutes>10080)throw Error('وقت نهاية التذكير أو مدته غير صالح.');
  const ident=uid??g.crypto?.randomUUID?.();
  if(typeof ident!=='string'||!/^[A-Za-z0-9._-]{1,100}$/.test(ident))throw Error('معرّف التذكير غير صالح.');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ExplApp//Local Reminders//AR','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+ident+'@explapp.local','DTSTAMP:'+stamp(now),'DTSTART:'+stamp(start),'DTEND:'+stamp(end),'SUMMARY:'+esc(name),'DESCRIPTION:'+esc(body),'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:'+(leadMinutes?'-PT'+leadMinutes+'M':'PT0M'),'DESCRIPTION:'+esc(name),'END:VALARM','END:VEVENT','END:VCALENDAR',''].map(fold).join('\r\n');
 }
 function calendarFile(config){return new File([eventText(config)],'explapp-reminder.ics',{type:'text/calendar;charset=utf-8'});}
 function canRequestPush(){
  const standalone=(g.navigator?.standalone===true)||g.matchMedia?.('(display-mode: standalone)').matches;
  return !!(standalone&&g.isSecureContext&&g.navigator?.serviceWorker&&g.PushManager&&g.Notification);
 }
 const api={eventText,calendarFile,canRequestPush};
 if(typeof module==='object'&&module.exports)module.exports=api;else g.ExplAppNotifications=Object.freeze(api);
})(globalThis);

