const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {ASSETS}=require('../table-offline');
test('all published conversion dependencies are versioned and in the same package',()=>{
  for(const [key,value] of Object.entries(ASSETS)){
    assert.match(value,/^\.\/vendor\/v1\//,key);
    assert.ok(fs.statSync(value).size>10000,key);
  }
});
test('the published app ships no Vision upload UI or proxy',()=>{
  const html=fs.readFileSync('index.html','utf8');
  assert.doesNotMatch(html,/visionEnabled|TableVision|visionEndpoint|https:\/\/(?:cdn\.jsdelivr|tessdata\.projectnaptha)/i);
  assert.ok(!fs.existsSync('vision-proxy'));
  assert.ok(!fs.existsSync('table-vision.js'));
});
