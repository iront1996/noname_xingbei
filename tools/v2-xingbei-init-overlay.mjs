// Sole approved V2 initialization exception; hash-bound and fail-closed.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
export const ORIGINAL_XINGBEI_SHA256="1548ad1e0d0f7d134fa728b9ac5596068a862ec083fd746de64b3eee7f02f4ab";
export function expectedXingBeiInitOverlay(source){
 const bytes=Buffer.isBuffer(source)?source:Buffer.from(source,"utf8");
 assert.equal(createHash("sha256").update(bytes).digest("hex"),ORIGINAL_XINGBEI_SHA256,"Original mode/xingBei.js changed; re-review this exception before syncing");
 const original=bytes.toString("utf8");
 const anchor="\t\tname:'xingBei',\n\t\tstart:function(){";
 const replacement="\t\tname:'xingBei',\n\t\t// V2 approved compatibility: initialize only missing native settings before startup.\n\t\tstartBefore:function(){\n\t\t\tif(lib.config.mode !== 'xingBei' || _status.connectMode) return;\n\t\t\tconst config=lib.config.mode_config.xingBei || {};\n\t\t\tfor(const key in lib.mode.xingBei.config){\n\t\t\t\tif(key==='update' || key in config) continue;\n\t\t\t\tconst cfg=get.copy(lib.mode.xingBei.config[key]);\n\t\t\t\tgame.saveConfig(key,cfg.init,'xingBei');\n\t\t\t}\n\t\t},\n\t\tstart:function(){";
 assert.equal(original.split(anchor).length,2,"Original startup anchor changed");
 return original.replace(anchor,()=>replacement);
}
