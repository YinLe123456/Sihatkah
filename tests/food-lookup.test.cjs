// Run with: node tests/food-lookup.test.cjs (requires TypeScript installed).
// The HTTP/Supabase/vision calls are mocked; no API tokens or live data used.
const fs = require('node:fs'); const vm = require('node:vm'); const assert = require('node:assert/strict');

let handler; let regional = []; let searches = []; let unauthorised = false;
const row = {id:'r1',external_id:'hawker:53',food_name:'Roti Prata (Plain/Kosong)',aliases:[],serving_weight_g:70,verification_status:'verified',estimation_method:'converted',kcal_per_100g:298.57,carbs_per_100g:45.71,sugar_per_100g:null,sodium_per_100g:551.43,protein_per_100g:7.14,fat_per_100g:10,satfat_per_100g:4.14,fibre_per_100g:2.43};
const nutrient=(id,value,unitName='G')=>({nutrientId:id,value,unitName});
const food=(description,kcal)=>({description,dataType:'SR Legacy',foodNutrients:[nutrient(1008,kcal,'KCAL'),nutrient(1005,14),nutrient(1003,1),nutrient(1004,0.2),nutrient(2000,9),nutrient(1093,1,'MG')]});
const sandbox={console,Request,Response,URL,fetch:async (url,options)=>{ assert.match(url,/api\.nal\.usda\.gov/); const q=JSON.parse(options.body).query; searches.push(q); const foods=q.includes('apple')?[food('Apple, candied',300),food('Apple, raw, with skin',52)]:q==='lentil curry'?[food('Lentil curry',100)]:q==='curry sauce'?[food('Curry sauce',70)]:q==='sambal'?[food('Red enchilada sauce',70)]:[];return Response.json({foods,totalHits:foods.length})},Deno:{env:{get:()=> 'test-key'},serve:f=>handler=f},createClient:()=>({auth:{getUser:async()=>({data:{user:unauthorised?null:{id:'test-user'}}})},from:()=>({select:()=>({eq:()=>({order:()=>({range:async()=>({data:regional.filter(x=>x.verification_status==='verified'),error:null})})})})})})};
const source=fs.readFileSync('tests/_transpiled.cjs','utf8');
vm.runInNewContext(source,sandbox);

const component=(name,estimated_grams,portion_description='portion')=>({name,estimated_grams,portion_description,confidence:'high'});
async function invoke(foodName,ingredients){const res=await handler(new Request('http://local',{method:'POST',headers:{Authorization:'Bearer mock','Content-Type':'application/json'},body:JSON.stringify({foodName,ingredients,skipVision:true,consent:true})}));assert.equal(res.status,200);return res.json()}
async function test(){
  regional=[];let r=await invoke('Apple',[component('Fresh red apple',100)]);assert.equal(r.nutritionPerServing.kcal,52);assert.equal(r.nutritionPerServing.sugar,9);assert.equal(r.coverage,1);assert.equal(r.partial,false);assert.match(r.sources[0],/raw, with skin/);console.log('PASS apple USDA fallback, raw-food matching, total-sugar mapping');
  regional=[{...row,id:'wrong',external_id:'hawker:55',food_name:'Roti John'},row];r=await invoke('Roti Canai',[component('Wheat flatbread (roti canai)',70),component('Dhal gravy',30),component('Curry sauce',20),component('Sambal',15)]);assert.equal(r.itemBreakdown[0].kcalContribution,209);assert.equal(r.nutritionPerServing.kcal,253);assert.equal(r.coverage,.75);assert.equal(r.partial,true);assert.equal(r.uncertainty,'high');assert.equal(r.nutritionPerServing.sugar,null);assert.match(r.sources[0],/Roti Prata/);assert(!r.sources.some(s=>s.includes('Roti John')||s.includes('enchilada')));console.log('PASS roti alias, separate sauce weights, missing sugar, partial confidence');
  r=await invoke('Roti canai',[component('Roti canai',null,'one piece')]);assert.equal(r.nutritionPerServing.kcal,209);assert.equal(r.ingredients[0].estimated_grams,70);console.log('PASS reference serving weight fallback when piece count is present');
  regional=[{...row,verification_status:'unverified'}];r=await invoke('Roti canai',[component('Roti canai',70)]);assert.equal(r.nutritionPerServing.kcal,null);assert.equal(r.uncertainty,'high');assert.equal(r.partial,true);console.log('PASS unverified reference excluded, no fabricated calories');
  unauthorised=true;const res=await handler(new Request('http://local',{method:'POST',headers:{Authorization:'Bearer invalid'},body:'{}'}));assert.equal(res.status,401);console.log('PASS invalid user rejected');
}

;(async()=>{await test();})().catch(e=>{console.error('TEST FAILURE:',e.message);process.exit(1)});
