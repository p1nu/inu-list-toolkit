const assert=require("node:assert/strict"),fs=require("node:fs");
(async()=>{
 const src=fs.readFileSync(require("node:path").join(__dirname,"..","static","src","js","filter_logic.js"),"utf8");
 const {buildFilter,supportsField}=await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"));
 const f=(type,extras={})=>({type,searchable:true,...extras});
 assert.deepEqual(buildFilter("name",f("char"),"ilike","A 'quoted' name"),["name","ilike","A 'quoted' name"]);
 assert.deepEqual(buildFilter("name",f("text"),"empty",""),["name","=",false]);
 assert.deepEqual(buildFilter("price",f("monetary"),">=","12.50"),["price",">=",12.5]);
 assert.deepEqual(buildFilter("qty",f("integer"),"=","-2"),["qty","=",-2]);
 assert.throws(()=>buildFilter("qty",f("integer"),"=","1.5"));
 assert.throws(()=>buildFilter("price",f("float"),"=","Infinity"));
 assert.throws(()=>buildFilter("price",f("float"),"=","1,234"));
 assert.deepEqual(buildFilter("active",f("boolean"),"=","false"),["active","=",false]);
 assert.deepEqual(buildFilter("state",f("selection",{selection:[["draft","Draft"],["done","Done"]]}),"=","done"),["state","=","done"]);
 assert.throws(()=>buildFilter("state",f("selection",{selection:[["draft","Draft"]]}),"=","done"));
 assert.deepEqual(buildFilter("date",f("date"),">=","2028-02-29"),["date",">=","2028-02-29"]);
 assert.throws(()=>buildFilter("date",f("date"),"=","2026-02-29"));
 assert.throws(()=>buildFilter("x.y",f("char"),"=","foo"));
 assert.throws(()=>buildFilter("name",f("char"),"untrusted","foo"));
 assert(!supportsField(f("many2one")));
 assert(!supportsField(f("datetime")));
 assert(!supportsField(f("char",{searchable:false})));
 console.log("17 standalone assertions passed.");
})().catch(e=>{console.error(e);process.exit(1)})

